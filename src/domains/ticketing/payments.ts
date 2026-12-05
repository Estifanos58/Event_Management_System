import {
  OrderStatus,
  PaymentAttemptStatus,
  Prisma,
  ReservationStatus,
  ScopeType,
} from "@prisma/client";
import crypto from "node:crypto";
import { writeAuditEvent } from "@/core/audit/audit";
import { ChapaApiError } from "@/core/chapa/client";
import { prisma } from "@/core/db/prisma";
import { env } from "@/core/env";
import { logWarn } from "@/core/observability/logger";
import {
  extractTraceContextFromMetadata,
  getTraceMetadataFromContext,
  withObservabilityContext,
} from "@/core/observability/context";
import {
  getPaymentProviderAdapter,
  normalizePaymentProviderId,
} from "@/domains/payments/providers/registry";
import type { PaymentProviderId } from "@/domains/payments/providers/types";
import { TicketingDomainError } from "@/domains/ticketing/errors";
import {
  assertUniqueConstraintError,
  lockOrderRow,
  requireTicketingSelfServicePermission,
} from "@/domains/ticketing/inventory";
import {
  canDowngradeOrderFromFailureCallback,
  isPaymentVerificationStale,
  markOrderCaptured,
  markPaymentFailed,
  markPaymentProcessing,
} from "@/domains/ticketing/payment-transitions";
import {
  ACTIVE_PAYMENT_ATTEMPT_STATUSES,
  isFailedPaymentStatus,
  isPendingPaymentStatus,
  isSuccessfulPaymentStatus,
  isTerminalPaymentAttemptStatus,
  normalizeProviderEventId,
  orderCurrencyUpper,
  parseInitializePaymentInput,
  parseRetryPaymentInput,
  toCurrencyAmount,
} from "@/domains/ticketing/schemas";
import type {
  ChapaTransactionProcessResult,
  InitializePaymentInput,
  OrderPaymentStatusSnapshot,
  RetryPaymentInput,
} from "@/domains/ticketing/types";

export {
  canDowngradeOrderFromFailureCallback,
  isPaymentVerificationStale,
  markOrderCaptured,
  markPaymentFailed,
  markPaymentProcessing,
};

export {
  cancelExpiredChapaTransactions,
  reconcilePendingPayments,
} from "@/domains/ticketing/payment-reconciliation";

export async function initializeOrderPayment(
  eventId: string,
  orderId: string,
  input: InitializePaymentInput,
) {
  const parsedInput = parseInitializePaymentInput(input);
  const authz = await requireTicketingSelfServicePermission(eventId, "payments.initialize");
  const providerId: PaymentProviderId = normalizePaymentProviderId(parsedInput.provider);
  const adapter = getPaymentProviderAdapter(providerId);

  const callbackPath =
    providerId === "CHAPA"
      ? "/api/payments/chapa/callback"
      : `/api/payments/${providerId.toLowerCase()}/callback`;

  const callbackUrl =
    parsedInput.callbackUrl ?? `${env.NEXT_PUBLIC_APP_URL}${callbackPath}`;
  const returnUrl =
    parsedInput.returnUrl ??
    `${env.NEXT_PUBLIC_APP_URL}/attendee/orders?orderId=${orderId}`;
  const traceMetadata = getTraceMetadataFromContext();

  type InitTxOutcome =
    | { kind: "REUSE"; attempt: NonNullable<Awaited<ReturnType<typeof prisma.paymentAttempt.findUnique>>> }
    | { kind: "EXPIRED_RESERVATION"; reservationId: string }
    | {
        kind: "FREE_CAPTURED";
        attemptId: string;
        txRef: string;
        orderId: string;
      }
    | {
        kind: "NEEDS_PROVIDER_INIT";
        attemptId: string;
        txRef: string;
        amountFormatted: string;
        currency: string;
        email: string;
        firstName: string;
        lastName: string;
        phoneNumber?: string;
      };

  let txOutcome: InitTxOutcome;

  try {
    txOutcome = await prisma.$transaction(async (tx): Promise<InitTxOutcome> => {
      await lockOrderRow(tx, orderId);

      const order = await tx.order.findFirst({
        where: {
          id: orderId,
          eventId,
          buyerUserId: authz.session.user.id,
        },
        include: {
          reservation: true,
        },
      });

      if (!order) {
        throw new TicketingDomainError(404, "RESERVATION_NOT_FOUND", "Order not found.");
      }

      const existingAttemptByKey = await tx.paymentAttempt.findUnique({
        where: { idempotencyKey: parsedInput.idempotencyKey },
      });

      if (existingAttemptByKey) {
        if (existingAttemptByKey.orderId !== order.id) {
          throw new TicketingDomainError(
            409,
            "UNPROCESSABLE_TICKETING",
            "Payment idempotency key is already associated with another order.",
          );
        }

        return {
          kind: "REUSE",
          attempt: existingAttemptByKey,
        };
      }

      if (order.status !== OrderStatus.PENDING) {
        throw new TicketingDomainError(
          409,
          "INVALID_STATE",
          "Payment can only be initialized for pending orders.",
        );
      }

      if (order.reservation.status !== ReservationStatus.PENDING) {
        throw new TicketingDomainError(
          409,
          "INVALID_STATE",
          "Order reservation is no longer active.",
        );
      }

      if (order.reservation.expiresAt.getTime() <= Date.now()) {
        return {
          kind: "EXPIRED_RESERVATION",
          reservationId: order.reservation.id,
        };
      }

      const existingActiveAttempt = await tx.paymentAttempt.findFirst({
        where: {
          orderId: order.id,
          status: { in: ACTIVE_PAYMENT_ATTEMPT_STATUSES },
        },
      });

      if (existingActiveAttempt) {
        throw new TicketingDomainError(
          409,
          "INVALID_STATE",
          "An active payment attempt already exists for this order.",
        );
      }

      const normalizedOrderCurrency = orderCurrencyUpper(order.currency);

      if (toCurrencyAmount(order.totalAmount) === 0) {
        const freeAttempt = await tx.paymentAttempt.create({
          data: {
            orderId: order.id,
            provider: "FREE",
            status: PaymentAttemptStatus.CAPTURED,
            amount: 0,
            currency: normalizedOrderCurrency,
            idempotencyKey: parsedInput.idempotencyKey,
            metadata: { flow: "free-order" },
          },
        });

        return {
          kind: "FREE_CAPTURED",
          attemptId: freeAttempt.id,
          txRef: `FREE-${freeAttempt.id}`,
          orderId: order.id,
        };
      }

      if (!adapter.supportedCurrencies.includes(normalizedOrderCurrency)) {
        throw new TicketingDomainError(
          422,
          "UNPROCESSABLE_TICKETING",
          `${adapter.label} does not support ${normalizedOrderCurrency}. Supported currencies: ${adapter.supportedCurrencies.join(", ")}.`,
        );
      }

      if (!adapter.isConfigured()) {
        throw new TicketingDomainError(
          503,
          "PROVIDER_NOT_CONFIGURED",
          `${adapter.label} is not configured. Missing environment variables: ${adapter.getMissingEnvKeys().join(", ")}.`,
        );
      }

      const buyerSnapshot = order.buyerSnapshot as {
        name?: string;
        email?: string;
        phoneNumber?: string;
      } | null;
      const buyerName = (buyerSnapshot?.name ?? "Buyer").trim();
      const nameParts = buyerName.split(/\s+/g).filter(Boolean);
      const firstName = nameParts[0] ?? "Buyer";
      const lastName = nameParts.slice(1).join(" ") || "User";
      const email = (buyerSnapshot?.email ?? "buyer@example.com").trim();
      const txRef = `order-${order.id}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;

      const createdAttempt = await tx.paymentAttempt.create({
        data: {
          orderId: order.id,
          provider: providerId,
          providerReference: txRef,
          status: PaymentAttemptStatus.INITIATED,
          amount: order.totalAmount,
          currency: normalizedOrderCurrency,
          idempotencyKey: parsedInput.idempotencyKey,
          metadata: {
            provider: providerId,
            callbackUrl,
            returnUrl,
            ...(traceMetadata ? { observability: traceMetadata } : {}),
          },
        },
      });

      return {
        kind: "NEEDS_PROVIDER_INIT",
        attemptId: createdAttempt.id,
        txRef,
        amountFormatted: toCurrencyAmount(order.totalAmount).toFixed(2),
        currency: normalizedOrderCurrency,
        email,
        firstName,
        lastName,
        phoneNumber: buyerSnapshot?.phoneNumber,
      };
    });
  } catch (error) {
    if (assertUniqueConstraintError(error, "idempotencyKey")) {
      const existing = await prisma.paymentAttempt.findUnique({
        where: { idempotencyKey: parsedInput.idempotencyKey },
      });

      if (existing && existing.orderId === orderId) {
        return existing;
      }

      throw new TicketingDomainError(
        409,
        "UNPROCESSABLE_TICKETING",
        "Payment idempotency key is already associated with another order.",
      );
    }

    if (assertUniqueConstraintError(error, "PaymentAttempt_one_active_per_order_idx")) {
      throw new TicketingDomainError(
        409,
        "INVALID_STATE",
        "An active payment attempt already exists for this order.",
      );
    }

    throw error;
  }

  if (txOutcome.kind === "REUSE") {
    return txOutcome.attempt;
  }

  if (txOutcome.kind === "EXPIRED_RESERVATION") {
    await prisma.reservation.update({
      where: { id: txOutcome.reservationId },
      data: { status: ReservationStatus.EXPIRED },
    });

    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "Reservation has expired before payment initialization.",
    );
  }

  if (txOutcome.kind === "FREE_CAPTURED") {
    await markOrderCaptured(
      txOutcome.orderId,
      txOutcome.attemptId,
      txOutcome.txRef,
      null,
      { flow: "free-order" },
    );

    return prisma.paymentAttempt.findUnique({
      where: { id: txOutcome.attemptId },
    });
  }

  let initResponse;
  try {
    initResponse = await adapter.initialize({
      orderId,
      txRef: txOutcome.txRef,
      amountFormatted: txOutcome.amountFormatted,
      currency: txOutcome.currency,
      callbackUrl,
      returnUrl,
      customer: {
        email: txOutcome.email,
        firstName: txOutcome.firstName,
        lastName: txOutcome.lastName,
        phoneNumber: txOutcome.phoneNumber,
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : `Failed to initialize payment with ${adapter.label}.`;

    await prisma.$transaction(async (tx) => {
      await lockOrderRow(tx, orderId);
      const currentAttempt = await tx.paymentAttempt.findUnique({
        where: { id: txOutcome.attemptId },
        select: { status: true },
      });

      if (currentAttempt && !isTerminalPaymentAttemptStatus(currentAttempt.status)) {
        await tx.paymentAttempt.update({
          where: { id: txOutcome.attemptId },
          data: {
            status: PaymentAttemptStatus.FAILED,
            failureCode: `${providerId}_INIT_REQUEST_ERROR`,
            callbackPayload: {
              source: "initialize",
              provider: providerId,
              error: errorMessage,
            } as Prisma.InputJsonValue,
          },
        });
      }
    });

    if (error instanceof TicketingDomainError) {
      throw error;
    }

    const status =
      error instanceof ChapaApiError && error.retryable ? 503 : 502;
    throw new TicketingDomainError(status, "UNPROCESSABLE_TICKETING", errorMessage);
  }

  const attempt = await prisma.$transaction(async (tx) => {
    await lockOrderRow(tx, orderId);
    const current = await tx.paymentAttempt.findUnique({
      where: { id: txOutcome.attemptId },
    });

    if (!current || isTerminalPaymentAttemptStatus(current.status)) {
      return current;
    }

    return tx.paymentAttempt.update({
      where: { id: txOutcome.attemptId },
      data: {
        checkoutUrl: initResponse.checkoutUrl,
        providerReference: initResponse.providerReference,
      },
    });
  });

  if (attempt) {
    await writeAuditEvent({
      actorId: authz.session.user.id,
      action: "payments.initialized",
      scopeType: ScopeType.EVENT,
      scopeId: eventId,
      targetType: "PaymentAttempt",
      targetId: attempt.id,
      newValue: {
        orderId,
        provider: providerId,
        providerReference: attempt.providerReference,
        checkoutUrl: attempt.checkoutUrl,
      },
    });
  }

  return attempt;
}

export async function processProviderTransactionByReference(
  provider: PaymentProviderId,
  txRef: string,
  providerEventId: string,
  payload: unknown,
  options?: {
    propagateTransientErrors?: boolean;
  },
): Promise<ChapaTransactionProcessResult> {
  const normalizedProvider = normalizePaymentProviderId(provider);
  const adapter = getPaymentProviderAdapter(normalizedProvider);
  const normalizedProviderEventId = normalizeProviderEventId(providerEventId) ?? txRef;

  const existingAttemptByEventId = await prisma.paymentAttempt.findFirst({
    where: {
      provider: normalizedProvider,
      providerEventId: normalizedProviderEventId,
    },
    include: {
      order: { select: { status: true } },
    },
  });

  const attempt =
    existingAttemptByEventId ??
    (await prisma.paymentAttempt.findFirst({
      where: {
        provider: normalizedProvider,
        providerReference: txRef,
      },
      include: {
        order: { select: { status: true } },
      },
    }));

  if (!attempt) {
    throw new TicketingDomainError(
      404,
      "RESERVATION_NOT_FOUND",
      "Payment attempt not found for transaction reference.",
    );
  }

  if (
    isTerminalPaymentAttemptStatus(attempt.status) ||
    attempt.order.status === OrderStatus.COMPLETED
  ) {
    return {
      idempotent: true,
      paymentAttemptId: attempt.id,
      orderId: attempt.orderId,
      status: attempt.status,
    };
  }

  const persistedTraceContext = extractTraceContextFromMetadata(attempt.metadata);

  const processAttempt = async (): Promise<ChapaTransactionProcessResult> => {
    try {
      const verified = await adapter.verifyTransaction(txRef);

      if (!verified.verified) {
        await markPaymentProcessing(
          attempt.id,
          normalizedProviderEventId,
          txRef,
          payload as Prisma.InputJsonValue,
        );

        return {
          idempotent: false,
          paymentAttemptId: attempt.id,
          orderId: attempt.orderId,
          status: PaymentAttemptStatus.PROCESSING,
        };
      }

      const status = (verified.status ?? "").toUpperCase();
      const expectedAmount = toCurrencyAmount(attempt.amount);
      const amountMatches =
        typeof verified.amount === "number" &&
        Number.isFinite(verified.amount) &&
        Math.abs(verified.amount - expectedAmount) < 0.01;
      const currencyMatches =
        orderCurrencyUpper(verified.currency ?? "") ===
        orderCurrencyUpper(attempt.currency);

      if (!amountMatches || !currencyMatches) {
        const failed = await markPaymentFailed(
          attempt.id,
          attempt.orderId,
          normalizedProviderEventId,
          payload as Prisma.InputJsonValue,
          "AMOUNT_OR_CURRENCY_MISMATCH",
        );

        return {
          idempotent: !failed.transitioned,
          paymentAttemptId: attempt.id,
          orderId: attempt.orderId,
          status: failed.transitioned
            ? PaymentAttemptStatus.FAILED
            : failed.currentStatus ?? attempt.status,
        };
      }

      if (isSuccessfulPaymentStatus(status)) {
        await markOrderCaptured(
          attempt.orderId,
          attempt.id,
          normalizedProviderEventId,
          txRef,
          payload as Prisma.InputJsonValue,
        );

        return {
          idempotent: false,
          paymentAttemptId: attempt.id,
          orderId: attempt.orderId,
          status: PaymentAttemptStatus.CAPTURED,
        };
      }

      if (isFailedPaymentStatus(status)) {
        const failed = await markPaymentFailed(
          attempt.id,
          attempt.orderId,
          normalizedProviderEventId,
          payload as Prisma.InputJsonValue,
          `${normalizedProvider}_STATUS_${status || "UNKNOWN"}`,
        );

        return {
          idempotent: !failed.transitioned,
          paymentAttemptId: attempt.id,
          orderId: attempt.orderId,
          status: failed.transitioned
            ? PaymentAttemptStatus.FAILED
            : failed.currentStatus ?? attempt.status,
        };
      }

      const processingStatus = isPendingPaymentStatus(status)
        ? PaymentAttemptStatus.PROCESSING
        : PaymentAttemptStatus.REQUIRES_ACTION;

      await markPaymentProcessing(
        attempt.id,
        normalizedProviderEventId,
        txRef,
        payload as Prisma.InputJsonValue,
        processingStatus,
      );

      return {
        idempotent: false,
        paymentAttemptId: attempt.id,
        orderId: attempt.orderId,
        status: processingStatus,
      };
    } catch (error) {
      if (error instanceof TicketingDomainError && error.status === 409) {
        throw error;
      }

      await markPaymentProcessing(
        attempt.id,
        normalizedProviderEventId,
        txRef,
        payload as Prisma.InputJsonValue,
      );

      const isTransient =
        (error instanceof ChapaApiError && error.retryable) ||
        (error instanceof TicketingDomainError && error.status >= 500);

      if (options?.propagateTransientErrors && isTransient) {
        throw new TicketingDomainError(
          503,
          "PROVIDER_VERIFICATION_UNAVAILABLE",
          error instanceof Error ? error.message : "Transient provider verification error.",
        );
      }

      return {
        idempotent: false,
        paymentAttemptId: attempt.id,
        orderId: attempt.orderId,
        status: PaymentAttemptStatus.PROCESSING,
      };
    }
  };

  if (persistedTraceContext) {
    return withObservabilityContext(persistedTraceContext, processAttempt);
  }

  return processAttempt();
}

export async function processChapaTransactionByReference(
  txRef: string,
  providerEventId: string,
  payload: unknown,
  options?: {
    propagateTransientErrors?: boolean;
  },
): Promise<ChapaTransactionProcessResult> {
  return processProviderTransactionByReference(
    "CHAPA",
    txRef,
    providerEventId,
    payload,
    options,
  );
}

export async function processProviderWebhook(
  provider: PaymentProviderId,
  signature: string | null,
  payload: unknown,
  options: {
    rawBody: string;
    propagateTransientErrors?: boolean;
  },
) {
  const adapter = getPaymentProviderAdapter(provider);
  const verified = adapter.verifyWebhookSignature({
    rawBody: options.rawBody,
    signature,
  });

  if (!verified) {
    throw new TicketingDomainError(
      401,
      "UNAUTHORIZED_WEBHOOK",
      `${adapter.label} webhook signature verification failed.`,
    );
  }

  const extracted = adapter.extractWebhookPayload(payload);
  if (!extracted) {
    throw new TicketingDomainError(
      400,
      "BAD_REQUEST",
      `${adapter.label} webhook payload is missing transaction reference.`,
    );
  }

  return processProviderTransactionByReference(
    adapter.id,
    extracted.txRef,
    extracted.providerEventId,
    payload,
    {
      propagateTransientErrors: options.propagateTransientErrors ?? true,
    },
  );
}

export async function processChapaWebhook(
  signature: string | null,
  payload: unknown,
  options?: {
    rawBody?: string;
    propagateTransientErrors?: boolean;
  },
) {
  return processProviderWebhook("CHAPA", signature, payload, {
    rawBody: options?.rawBody ?? JSON.stringify(payload ?? {}),
    propagateTransientErrors: options?.propagateTransientErrors ?? true,
  });
}

export async function processProviderCallback(
  provider: PaymentProviderId,
  payload: unknown,
) {
  const adapter = getPaymentProviderAdapter(provider);
  const extracted = adapter.extractWebhookPayload(payload);
  if (!extracted) {
    throw new TicketingDomainError(
      400,
      "BAD_REQUEST",
      `${adapter.label} callback payload is missing transaction reference.`,
    );
  }

  return processProviderTransactionByReference(
    adapter.id,
    extracted.txRef,
    extracted.providerEventId,
    payload,
  );
}

export async function processChapaCallback(payload: unknown) {
  return processProviderCallback("CHAPA", payload);
}

export async function retryOrderPayment(
  eventId: string,
  orderId: string,
  input: RetryPaymentInput,
) {
  const parsedInput = parseRetryPaymentInput(input);
  const authz = await requireTicketingSelfServicePermission(eventId, "payments.retry");

  await prisma.$transaction(async (tx) => {
    await lockOrderRow(tx, orderId);

    const order = await tx.order.findFirst({
      where: {
        id: orderId,
        eventId,
        buyerUserId: authz.session.user.id,
      },
      include: { reservation: true },
    });

    if (!order) {
      throw new TicketingDomainError(404, "RESERVATION_NOT_FOUND", "Order not found.");
    }

    const existingAttemptByKey = await tx.paymentAttempt.findUnique({
      where: { idempotencyKey: parsedInput.idempotencyKey },
      select: { id: true, orderId: true },
    });

    if (existingAttemptByKey) {
      if (existingAttemptByKey.orderId !== order.id) {
        throw new TicketingDomainError(
          409,
          "UNPROCESSABLE_TICKETING",
          "Payment idempotency key is already associated with another order.",
        );
      }

      return;
    }

    if (order.status !== OrderStatus.FAILED && order.status !== OrderStatus.PENDING) {
      throw new TicketingDomainError(
        409,
        "INVALID_STATE",
        "Order retry is allowed only for FAILED or PENDING orders.",
      );
    }

    if (order.reservation.status !== ReservationStatus.PENDING) {
      throw new TicketingDomainError(
        409,
        "INVALID_STATE",
        "Reservation is not active for payment retry.",
      );
    }

    if (order.reservation.expiresAt.getTime() <= Date.now()) {
      throw new TicketingDomainError(
        409,
        "INVALID_STATE",
        "Reservation has expired; create a new reservation before retrying payment.",
      );
    }

    const activeAttempt = await tx.paymentAttempt.findFirst({
      where: {
        orderId: order.id,
        status: { in: ACTIVE_PAYMENT_ATTEMPT_STATUSES },
      },
      select: { id: true },
    });

    if (activeAttempt) {
      throw new TicketingDomainError(
        409,
        "INVALID_STATE",
        "An active payment attempt already exists for this order.",
      );
    }

    if (order.status === OrderStatus.FAILED) {
      await tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.PENDING },
      });
    }
  });

  return initializeOrderPayment(eventId, orderId, {
    idempotencyKey: parsedInput.idempotencyKey,
    provider: parsedInput.provider,
    returnUrl: parsedInput.returnUrl,
  });
}

export async function getMyOrderPaymentStatus(
  eventId: string,
  orderId: string,
): Promise<OrderPaymentStatusSnapshot> {
  const authz = await requireTicketingSelfServicePermission(
    eventId,
    "payments.status.mine.read",
  );

  const loadOrderStatusRecord = () =>
    prisma.order.findFirst({
      where: {
        id: orderId,
        eventId,
        buyerUserId: authz.session.user.id,
      },
      select: {
        id: true,
        status: true,
        totalAmount: true,
        currency: true,
        completedAt: true,
        updatedAt: true,
        paymentAttempts: {
          orderBy: { updatedAt: "desc" },
          take: 1,
          select: {
            id: true,
            status: true,
            provider: true,
            providerReference: true,
            checkoutUrl: true,
            failureCode: true,
            updatedAt: true,
          },
        },
      },
    });

  let order = await loadOrderStatusRecord();

  if (!order) {
    throw new TicketingDomainError(404, "RESERVATION_NOT_FOUND", "Order not found.");
  }

  const shouldSynchronizeWithProvider = (() => {
    const latestAttempt = order.paymentAttempts[0];

    if (!latestAttempt) {
      return false;
    }

    if (order.status === OrderStatus.COMPLETED) {
      return false;
    }

    if (latestAttempt.provider === "FREE" || !latestAttempt.providerReference) {
      return false;
    }

    return !isTerminalPaymentAttemptStatus(latestAttempt.status);
  })();

  if (shouldSynchronizeWithProvider) {
    const latestAttempt = order.paymentAttempts[0]!;

    try {
      const providerId = normalizePaymentProviderId(latestAttempt.provider);
      await processProviderTransactionByReference(
        providerId,
        latestAttempt.providerReference!,
        latestAttempt.providerReference!,
        {
          source: "status_sync",
          orderId,
          paymentAttemptId: latestAttempt.id,
        },
      );

      const refreshedOrder = await loadOrderStatusRecord();
      if (refreshedOrder) {
        order = refreshedOrder;
      }
    } catch (error) {
      logWarn("payments.status_sync.transient_failure", {
        orderId,
        paymentAttemptId: latestAttempt.id,
        provider: latestAttempt.provider,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const latestAttempt = order.paymentAttempts[0];

  const isFinal =
    order.status === OrderStatus.COMPLETED ||
    latestAttempt?.status === PaymentAttemptStatus.CAPTURED ||
    latestAttempt?.status === PaymentAttemptStatus.FAILED ||
    latestAttempt?.status === PaymentAttemptStatus.VOIDED ||
    latestAttempt?.status === PaymentAttemptStatus.REFUNDED;

  return {
    orderId: order.id,
    orderStatus: order.status,
    totalAmount: toCurrencyAmount(order.totalAmount),
    currency: order.currency,
    paymentAttemptId: latestAttempt?.id,
    paymentAttemptStatus: latestAttempt?.status,
    paymentProvider: latestAttempt?.provider,
    providerReference: latestAttempt?.providerReference ?? undefined,
    checkoutUrl: latestAttempt?.checkoutUrl ?? undefined,
    failureCode: latestAttempt?.failureCode ?? undefined,
    completedAt: order.completedAt?.toISOString(),
    updatedAt: (latestAttempt?.updatedAt ?? order.updatedAt).toISOString(),
    isFinal,
  };
}

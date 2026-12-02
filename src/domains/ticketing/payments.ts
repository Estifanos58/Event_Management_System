import {
  NotificationType,
  OrderStatus,
  PaymentAttemptStatus,
  Prisma,
  ReservationStatus,
  ScopeType,
  TicketStatus,
} from "@prisma/client";
import crypto from "node:crypto";
import { writeAuditEvent } from "@/core/audit/audit";
import {
  cancelChapaTransaction,
  initializeChapaPayment,
  verifyChapaPayment,
} from "@/core/chapa/client";
import { verifyChapaPayloadSignature } from "@/core/chapa/signature";
import { prisma } from "@/core/db/prisma";
import { env } from "@/core/env";
import {
  extractTraceContextFromMetadata,
  getTraceMetadataFromContext,
  withObservabilityContext,
} from "@/core/observability/context";
import { enqueueOrderConfirmationNotification, enqueueSystemNotification } from "@/domains/notifications/service";
import { TicketingDomainError } from "@/domains/ticketing/errors";
import {
  assertInventoryInvariant,
  assertUniqueConstraintError,
  generateTicketQrToken,
  getEventInventoryState,
  getTicketClassInventoryState,
  lockEventRow,
  lockOrderRow,
  lockTicketClassRows,
  requireTicketingSelfServicePermission,
} from "@/domains/ticketing/inventory";
import {
  ACTIVE_PAYMENT_ATTEMPT_STATUSES,
  isFailedPaymentStatus,
  isPendingPaymentStatus,
  isSuccessfulPaymentStatus,
  isTerminalPaymentAttemptStatus,
  normalizeProviderEventId,
  now,
  orderCurrencyUpper,
  parseInitializePaymentInput,
  parseRetryPaymentInput,
  toChapaCallbackInput,
  toCurrencyAmount,
} from "@/domains/ticketing/schemas";
import type {
  ChapaTransactionProcessResult,
  InitializePaymentInput,
  OrderPaymentStatusSnapshot,
  PaymentReconciliationResult,
  RetryPaymentInput,
} from "@/domains/ticketing/types";

const EXPIRED_PAYMENT_GRACE_MS = 5 * 60 * 1000;
const STALE_PENDING_PAYMENT_AGE_MS = 24 * 60 * 60 * 1000;

export function canDowngradeOrderFromFailureCallback(input: {
  orderStatus: OrderStatus;
  attemptStatus: PaymentAttemptStatus;
  hasOtherCapturedAttempt: boolean;
}): boolean {
  if (
    input.orderStatus === OrderStatus.COMPLETED ||
    input.orderStatus === OrderStatus.CANCELLED
  ) {
    return false;
  }

  if (isTerminalPaymentAttemptStatus(input.attemptStatus)) {
    return false;
  }

  if (input.hasOtherCapturedAttempt) {
    return false;
  }

  return true;
}

export function isPaymentVerificationStale(input: {
  reservationStatus: ReservationStatus;
  reservationExpiresAt: Date;
  attemptCreatedAt: Date;
  nowMs?: number;
}): boolean {
  const currentMs = input.nowMs ?? Date.now();
  const expiredPastGrace =
    (input.reservationStatus === ReservationStatus.EXPIRED ||
      input.reservationExpiresAt.getTime() <= currentMs - EXPIRED_PAYMENT_GRACE_MS) &&
    input.reservationStatus !== ReservationStatus.CONFIRMED;
  const exceedsMaxAge =
    currentMs - input.attemptCreatedAt.getTime() >= STALE_PENDING_PAYMENT_AGE_MS;

  return expiredPastGrace || exceedsMaxAge;
}

function assertWebhookSignature(
  receivedSignature: string | null,
  rawBody: string,
) {
  if (
    !verifyChapaPayloadSignature({
      rawBody,
      signature: receivedSignature,
    })
  ) {
    throw new TicketingDomainError(
      401,
      "UNAUTHORIZED_WEBHOOK",
      "Webhook signature verification failed.",
    );
  }
}

type AttendeeSnapshotEntry = {
  ticketClassId?: string;
  attendeeUserId?: string;
  attendeeEmail?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function resolveAttendeeAssignments(
  tx: Prisma.TransactionClient,
  order: {
    attendeeSnapshot: Prisma.JsonValue | null;
    buyerUserId: string;
  },
) {
  if (!Array.isArray(order.attendeeSnapshot)) {
    return new Map<string, string[]>();
  }

  const snapshotEntries: AttendeeSnapshotEntry[] = [];

  for (const value of order.attendeeSnapshot) {
    if (!isRecord(value)) {
      continue;
    }

    const ticketClassIdRaw = value["ticketClassId"];
    const attendeeUserIdRaw = value["attendeeUserId"];
    const attendeeEmailRaw = value["attendeeEmail"];

    snapshotEntries.push({
      ticketClassId:
        typeof ticketClassIdRaw === "string" ? ticketClassIdRaw.trim() : undefined,
      attendeeUserId:
        typeof attendeeUserIdRaw === "string" ? attendeeUserIdRaw.trim() : undefined,
      attendeeEmail:
        typeof attendeeEmailRaw === "string" ? attendeeEmailRaw.trim() : undefined,
    });
  }

  const requestedUserIds = Array.from(
    new Set(
      snapshotEntries
        .map((entry) => entry.attendeeUserId)
        .filter((value): value is string => Boolean(value)),
    ),
  );
  const requestedEmails = Array.from(
    new Set(
      snapshotEntries
        .map((entry) => entry.attendeeEmail?.toLowerCase())
        .filter((value): value is string => Boolean(value)),
    ),
  );

  const [usersById, usersByEmail] = await Promise.all([
    requestedUserIds.length
      ? tx.user.findMany({
          where: {
            id: {
              in: requestedUserIds,
            },
          },
          select: {
            id: true,
          },
        })
      : Promise.resolve([]),
    requestedEmails.length
      ? tx.user.findMany({
          where: {
            email: {
              in: requestedEmails,
            },
          },
          select: {
            id: true,
            email: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const validUserIds = new Set(usersById.map((user) => user.id));
  const validUsersByEmail = new Map(
    usersByEmail.map((user) => [user.email.toLowerCase(), user.id]),
  );
  const assignments = new Map<string, string[]>();

  for (const entry of snapshotEntries) {
    if (!entry.ticketClassId) {
      continue;
    }

    const resolvedUserId =
      (entry.attendeeUserId && validUserIds.has(entry.attendeeUserId)
        ? entry.attendeeUserId
        : undefined) ??
      (entry.attendeeEmail
        ? validUsersByEmail.get(entry.attendeeEmail.toLowerCase())
        : undefined) ??
      order.buyerUserId;

    const queue = assignments.get(entry.ticketClassId) ?? [];
    queue.push(resolvedUserId);
    assignments.set(entry.ticketClassId, queue);
  }

  return assignments;
}

export async function initializeOrderPayment(
  eventId: string,
  orderId: string,
  input: InitializePaymentInput,
) {
  const parsedInput = parseInitializePaymentInput(input);
  const authz = await requireTicketingSelfServicePermission(eventId, "payments.initialize");

  const callbackUrl =
    parsedInput.callbackUrl ??
    `${env.NEXT_PUBLIC_APP_URL}/api/payments/chapa/callback`;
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
        kind: "NEEDS_CHAPA_INIT";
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
        where: {
          idempotencyKey: parsedInput.idempotencyKey,
        },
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
          status: {
            in: ACTIVE_PAYMENT_ATTEMPT_STATUSES,
          },
        },
      });

      if (existingActiveAttempt) {
        throw new TicketingDomainError(
          409,
          "INVALID_STATE",
          "An active payment attempt already exists for this order.",
        );
      }

      if (toCurrencyAmount(order.totalAmount) === 0) {
        const freeAttempt = await tx.paymentAttempt.create({
          data: {
            orderId: order.id,
            provider: "FREE",
            status: PaymentAttemptStatus.CAPTURED,
            amount: 0,
            currency: order.currency,
            idempotencyKey: parsedInput.idempotencyKey,
            metadata: {
              flow: "free-order",
            },
          },
        });

        return {
          kind: "FREE_CAPTURED",
          attemptId: freeAttempt.id,
          txRef: `FREE-${freeAttempt.id}`,
          orderId: order.id,
        };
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
          provider: "CHAPA",
          providerReference: txRef,
          status: PaymentAttemptStatus.INITIATED,
          amount: order.totalAmount,
          currency: order.currency,
          idempotencyKey: parsedInput.idempotencyKey,
          metadata: {
            callbackUrl,
            returnUrl,
            ...(traceMetadata ? { observability: traceMetadata } : {}),
          },
        },
      });

      return {
        kind: "NEEDS_CHAPA_INIT",
        attemptId: createdAttempt.id,
        txRef,
        amountFormatted: toCurrencyAmount(order.totalAmount).toFixed(2),
        currency: order.currency,
        email,
        firstName,
        lastName,
        phoneNumber: buyerSnapshot?.phoneNumber,
      };
    });
  } catch (error) {
    if (assertUniqueConstraintError(error, "idempotencyKey")) {
      const existing = await prisma.paymentAttempt.findUnique({
        where: {
          idempotencyKey: parsedInput.idempotencyKey,
        },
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
      where: {
        id: txOutcome.reservationId,
      },
      data: {
        status: ReservationStatus.EXPIRED,
      },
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
      {
        flow: "free-order",
      },
    );

    const finalized = await prisma.paymentAttempt.findUnique({
      where: {
        id: txOutcome.attemptId,
      },
    });

    return finalized;
  }

  let chapaResponse;
  try {
    chapaResponse = await initializeChapaPayment({
      amount: txOutcome.amountFormatted,
      currency: txOutcome.currency,
      tx_ref: txOutcome.txRef,
      callback_url: callbackUrl,
      return_url: returnUrl,
      customization: {
        title: "Ticket Purchase",
        description: `Order ${orderId}`,
      },
      customer: {
        email: txOutcome.email,
        firstName: txOutcome.firstName,
        lastName: txOutcome.lastName,
        phoneNumber: txOutcome.phoneNumber,
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Failed to initialize payment with Chapa.";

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
            failureCode: "CHAPA_INIT_REQUEST_ERROR",
            callbackPayload: {
              source: "initialize",
              error: errorMessage,
            } as Prisma.InputJsonValue,
          },
        });
      }
    });

    throw new TicketingDomainError(502, "UNPROCESSABLE_TICKETING", errorMessage);
  }

  if (chapaResponse.status !== "success" || !chapaResponse.data?.checkout_url) {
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
            failureCode: "CHAPA_INIT_FAILED",
            callbackPayload: chapaResponse as unknown as Prisma.InputJsonValue,
          },
        });
      }
    });

    throw new TicketingDomainError(
      502,
      "UNPROCESSABLE_TICKETING",
      chapaResponse.message || "Failed to initialize payment with Chapa.",
    );
  }

  const attempt = await prisma.$transaction(async (tx) => {
    await lockOrderRow(tx, orderId);
    const current = await tx.paymentAttempt.findUnique({
      where: {
        id: txOutcome.attemptId,
      },
    });

    if (!current || isTerminalPaymentAttemptStatus(current.status)) {
      return current;
    }

    return tx.paymentAttempt.update({
      where: {
        id: txOutcome.attemptId,
      },
      data: {
        checkoutUrl: chapaResponse.data!.checkout_url,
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
        providerReference: attempt.providerReference,
        checkoutUrl: attempt.checkoutUrl,
      },
    });
  }

  return attempt;
}

export async function markPaymentFailed(
  attemptId: string,
  orderId: string,
  providerEventId: string,
  callbackPayload: Prisma.InputJsonValue,
  failureCode: string,
) {
  const outcome = await prisma.$transaction(async (tx) => {
    await lockOrderRow(tx, orderId);

    const [order, attempt, capturedSibling] = await Promise.all([
      tx.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          status: true,
          eventId: true,
          buyerUserId: true,
          event: {
            select: {
              title: true,
            },
          },
        },
      }),
      tx.paymentAttempt.findUnique({
        where: { id: attemptId },
        select: {
          id: true,
          status: true,
        },
      }),
      tx.paymentAttempt.findFirst({
        where: {
          orderId,
          id: { not: attemptId },
          status: {
            in: [PaymentAttemptStatus.CAPTURED, PaymentAttemptStatus.REFUNDED],
          },
        },
        select: {
          id: true,
        },
      }),
    ]);

    if (!order || !attempt) {
      return { transitioned: false as const };
    }

    if (
      !canDowngradeOrderFromFailureCallback({
        orderStatus: order.status,
        attemptStatus: attempt.status,
        hasOtherCapturedAttempt: Boolean(capturedSibling),
      })
    ) {
      return {
        transitioned: false as const,
        order,
        currentStatus: attempt.status,
      };
    }

    await tx.paymentAttempt.update({
      where: {
        id: attemptId,
      },
      data: {
        status: PaymentAttemptStatus.FAILED,
        failureCode,
        providerEventId,
        callbackPayload,
      },
    });

    await tx.order.update({
      where: {
        id: orderId,
      },
      data: {
        status: OrderStatus.FAILED,
      },
    });

    return {
      transitioned: true as const,
      order,
    };
  });

  if (outcome.transitioned) {
    void enqueueSystemNotification({
      eventId: outcome.order.eventId,
      userIds: [outcome.order.buyerUserId],
      type: NotificationType.PAYMENT_FAILED,
      subject: `Payment failed for ${outcome.order.event.title}`,
      content:
        "We could not complete your payment. Retry checkout if your reservation is still active.",
      idempotencyKeyBase: `txn:payment-failed:${attemptId}`,
      metadata: {
        orderId: outcome.order.id,
        eventTitle: outcome.order.event.title,
        failureCode,
        retryUrl: `${env.NEXT_PUBLIC_APP_URL}/attendee/dashboard`,
      },
      maxAttempts: 6,
    }).catch((error) => {
      console.warn("Failed to enqueue payment failure notification", {
        attemptId,
        orderId,
        error: error instanceof Error ? error.message : "unknown",
      });
    });
  }

  return outcome;
}

export async function markPaymentProcessing(
  attemptId: string,
  providerEventId: string,
  providerReference: string,
  callbackPayload: Prisma.InputJsonValue,
  status: PaymentAttemptStatus = PaymentAttemptStatus.PROCESSING,
) {
  await prisma.$transaction(async (tx) => {
    const attempt = await tx.paymentAttempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        orderId: true,
        status: true,
      },
    });

    if (!attempt) {
      return;
    }

    await lockOrderRow(tx, attempt.orderId);

    const [freshAttempt, order] = await Promise.all([
      tx.paymentAttempt.findUnique({
        where: { id: attemptId },
        select: { status: true },
      }),
      tx.order.findUnique({
        where: { id: attempt.orderId },
        select: { status: true },
      }),
    ]);

    if (
      !freshAttempt ||
      !order ||
      order.status === OrderStatus.COMPLETED ||
      order.status === OrderStatus.CANCELLED ||
      isTerminalPaymentAttemptStatus(freshAttempt.status)
    ) {
      return;
    }

    await tx.paymentAttempt.update({
      where: {
        id: attemptId,
      },
      data: {
        status,
        providerEventId,
        providerReference,
        callbackPayload,
        failureCode: null,
      },
    });
  });
}

export async function markOrderCaptured(
  orderId: string,
  paymentAttemptId: string,
  providerEventId: string,
  providerReference: string | null,
  callbackPayload: Prisma.InputJsonValue,
) {
  const result = await prisma.$transaction(
    async (tx) => {
      await lockOrderRow(tx, orderId);

      const order = await tx.order.findUnique({
        where: {
          id: orderId,
        },
        include: {
          event: {
            select: {
              id: true,
              totalCapacity: true,
            },
          },
          reservation: {
            include: {
              items: true,
            },
          },
        },
      });

      if (!order) {
        throw new TicketingDomainError(404, "RESERVATION_NOT_FOUND", "Order not found.");
      }

      if (order.status === OrderStatus.COMPLETED) {
        const currentAttempt = await tx.paymentAttempt.findUnique({
          where: { id: paymentAttemptId },
          select: { status: true },
        });

        if (
          currentAttempt &&
          !isTerminalPaymentAttemptStatus(currentAttempt.status)
        ) {
          await tx.paymentAttempt.update({
            where: {
              id: paymentAttemptId,
            },
            data: {
              status: PaymentAttemptStatus.CAPTURED,
              providerEventId,
              providerReference: providerReference ?? undefined,
              callbackPayload,
            },
          });
        }

        return {
          order,
          issuedTickets: [] as string[],
          alreadyCompleted: true,
        };
      }

      if (order.reservation.status !== ReservationStatus.PENDING) {
        throw new TicketingDomainError(
          409,
          "INVALID_STATE",
          "Only pending reservations can be confirmed from payment capture.",
        );
      }

      await lockEventRow(tx, order.eventId);
      await lockTicketClassRows(
        tx,
        order.reservation.items.map((item) => item.ticketClassId),
      );

      for (const item of order.reservation.items) {
        const inventoryState = await getTicketClassInventoryState(tx, item.ticketClassId);
        assertInventoryInvariant(inventoryState);

        if (inventoryState.available < item.quantity) {
          throw new TicketingDomainError(
            409,
            "INVENTORY_UNAVAILABLE",
            "Inventory became unavailable before payment capture could finalize.",
          );
        }
      }

      const eventInventory = await getEventInventoryState(
        tx,
        order.eventId,
        order.event.totalCapacity,
      );

      if (eventInventory) {
        assertInventoryInvariant(eventInventory);

        const totalRequestedQuantity = order.reservation.items.reduce(
          (sum, item) => sum + item.quantity,
          0,
        );

        if (eventInventory.available < totalRequestedQuantity) {
          throw new TicketingDomainError(
            409,
            "INVENTORY_UNAVAILABLE",
            "Event-level capacity is no longer sufficient for this order.",
          );
        }
      }

      const attendeeAssignments = await resolveAttendeeAssignments(tx, order);
      const issuedTicketIds: string[] = [];

      for (const item of order.reservation.items) {
        const attendeeQueue = attendeeAssignments.get(item.ticketClassId) ?? [];

        for (let index = 0; index < item.quantity; index += 1) {
          const attendeeId = attendeeQueue.shift() ?? order.buyerUserId;

          const ticket = await tx.ticket.create({
            data: {
              eventId: order.eventId,
              ticketClassId: item.ticketClassId,
              orderId: order.id,
              ownerId: order.buyerUserId,
              attendeeId,
              qrToken: crypto.randomUUID(),
              status: TicketStatus.VALID,
              deliveryChannels: {
                email: true,
                inApp: true,
              } as Prisma.InputJsonValue,
            },
            select: {
              id: true,
              issuedAt: true,
            },
          });

          await tx.ticket.update({
            where: {
              id: ticket.id,
            },
            data: {
              qrToken: generateTicketQrToken({
                ticketId: ticket.id,
                buyerId: order.buyerUserId,
                eventId: order.eventId,
                boughtAt: ticket.issuedAt,
              }),
            },
          });

          issuedTicketIds.push(ticket.id);
        }
      }

      const updatedOrder = await tx.order.update({
        where: {
          id: order.id,
        },
        data: {
          status: OrderStatus.COMPLETED,
          completedAt: now(),
        },
      });

      await tx.reservation.update({
        where: {
          id: order.reservationId,
        },
        data: {
          status: ReservationStatus.CONFIRMED,
        },
      });

      await tx.paymentAttempt.update({
        where: {
          id: paymentAttemptId,
        },
        data: {
          status: PaymentAttemptStatus.CAPTURED,
          providerEventId,
          providerReference: providerReference ?? undefined,
          callbackPayload,
        },
      });

      return {
        order: updatedOrder,
        issuedTickets: issuedTicketIds,
        alreadyCompleted: false,
      };
    },
    {
      maxWait: 10_000,
      timeout: 30_000,
    },
  );

  if (!result.alreadyCompleted) {
    await writeAuditEvent({
      action: "payments.captured",
      scopeType: ScopeType.EVENT,
      scopeId: result.order.eventId,
      targetType: "Order",
      targetId: result.order.id,
      newValue: {
        paymentAttemptId,
        ticketCount: result.issuedTickets.length,
      },
    });

    void enqueueOrderConfirmationNotification(result.order.id).catch((error) => {
      console.warn("Failed to enqueue order confirmation notification", {
        orderId: result.order.id,
        error: error instanceof Error ? error.message : "unknown",
      });
    });
  }

  return {
    order: result.order,
    issuedTickets: result.issuedTickets,
  };
}

export async function processChapaTransactionByReference(
  txRef: string,
  providerEventId: string,
  payload: unknown,
): Promise<ChapaTransactionProcessResult> {
  const normalizedProviderEventId = normalizeProviderEventId(providerEventId) ?? txRef;

  const existingAttemptByEventId = await prisma.paymentAttempt.findFirst({
    where: {
      provider: "CHAPA",
      providerEventId: normalizedProviderEventId,
    },
    include: {
      order: {
        select: {
          status: true,
        },
      },
    },
  });

  const attempt =
    existingAttemptByEventId ??
    (await prisma.paymentAttempt.findFirst({
      where: {
        provider: "CHAPA",
        providerReference: txRef,
      },
      include: {
        order: {
          select: {
            status: true,
          },
        },
      },
    }));

  if (!attempt) {
    throw new TicketingDomainError(
      404,
      "RESERVATION_NOT_FOUND",
      "Payment attempt not found for tx_ref.",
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
      const verified = await verifyChapaPayment(txRef);

      if (verified.status !== "success" || !verified.data) {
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

      const status = (verified.data.status ?? "").toUpperCase();
      const verifiedAmount = Number(verified.data.amount);
      const expectedAmount = toCurrencyAmount(attempt.amount);
      const amountMatches =
        Number.isFinite(verifiedAmount) &&
        Math.abs(verifiedAmount - expectedAmount) < 0.01;
      const currencyMatches =
        (verified.data.currency ?? "").toUpperCase() ===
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
          `CHAPA_STATUS_${status || "UNKNOWN"}`,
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
    } catch {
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
  };

  if (persistedTraceContext) {
    return withObservabilityContext(persistedTraceContext, processAttempt);
  }

  return processAttempt();
}

export async function processChapaWebhook(
  signature: string | null,
  payload: unknown,
  options?: {
    skipSignatureVerification?: boolean;
    rawBody?: string;
  },
) {
  const rawBody = options?.rawBody ?? JSON.stringify(payload ?? {});

  if (!options?.skipSignatureVerification) {
    assertWebhookSignature(signature, rawBody);
  }

  const callbackInput = toChapaCallbackInput(payload);

  return processChapaTransactionByReference(
    callbackInput.txRef,
    callbackInput.providerEventId ?? callbackInput.txRef,
    payload,
  );
}

export async function processChapaCallback(payload: unknown) {
  const callbackInput = toChapaCallbackInput(payload);

  return processChapaTransactionByReference(
    callbackInput.txRef,
    callbackInput.providerEventId ?? callbackInput.txRef,
    payload,
  );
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
      include: {
        reservation: true,
      },
    });

    if (!order) {
      throw new TicketingDomainError(404, "RESERVATION_NOT_FOUND", "Order not found.");
    }

    const existingAttemptByKey = await tx.paymentAttempt.findUnique({
      where: {
        idempotencyKey: parsedInput.idempotencyKey,
      },
      select: {
        id: true,
        orderId: true,
      },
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
        status: {
          in: ACTIVE_PAYMENT_ATTEMPT_STATUSES,
        },
      },
      select: {
        id: true,
      },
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
        where: {
          id: order.id,
        },
        data: {
          status: OrderStatus.PENDING,
        },
      });
    }
  });

  return initializeOrderPayment(eventId, orderId, {
    idempotencyKey: parsedInput.idempotencyKey,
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
          orderBy: {
            updatedAt: "desc",
          },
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

    if (latestAttempt.provider !== "CHAPA" || !latestAttempt.providerReference) {
      return false;
    }

    return !isTerminalPaymentAttemptStatus(latestAttempt.status);
  })();

  if (shouldSynchronizeWithProvider) {
    const latestAttempt = order.paymentAttempts[0]!;

    try {
      await processChapaTransactionByReference(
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
    } catch {
      // Ignore sync failures here; caller still receives the latest persisted snapshot.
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

export async function reconcilePendingPayments(
  limit = 100,
): Promise<PaymentReconciliationResult> {
  const attempts = await prisma.paymentAttempt.findMany({
    where: {
      provider: "CHAPA",
      status: {
        in: ACTIVE_PAYMENT_ATTEMPT_STATUSES,
      },
    },
    include: {
      order: {
        select: {
          status: true,
          reservation: {
            select: {
              status: true,
              expiresAt: true,
            },
          },
        },
      },
    },
    orderBy: {
      createdAt: "asc",
    },
    take: limit,
  });

  let captured = 0;
  let failed = 0;
  let unresolved = 0;

  for (const attempt of attempts) {
    if (attempt.order.status === OrderStatus.COMPLETED) {
      unresolved += 1;
      continue;
    }

    const isStale = isPaymentVerificationStale({
      reservationStatus: attempt.order.reservation.status,
      reservationExpiresAt: attempt.order.reservation.expiresAt,
      attemptCreatedAt: attempt.createdAt,
    });

    if (!attempt.providerReference) {
      if (isStale) {
        const res = await markPaymentFailed(
          attempt.id,
          attempt.orderId,
          `MISSING-REF-${attempt.id}`,
          { reconciliation: true, reason: "missing_provider_reference_stale" },
          "RECONCILIATION_MISSING_REFERENCE",
        );
        if (res.transitioned) {
          failed += 1;
          continue;
        }
      }
      unresolved += 1;
      continue;
    }

    try {
      const verified = await verifyChapaPayment(attempt.providerReference);

      if (verified.status !== "success" || !verified.data) {
        if (isStale) {
          const res = await markPaymentFailed(
            attempt.id,
            attempt.orderId,
            attempt.providerReference,
            {
              reconciliation: true,
              reason: "verification_failed_stale",
              verified,
            } as unknown as Prisma.InputJsonValue,
            "RECONCILIATION_EXPIRED",
          );
          if (res.transitioned) {
            failed += 1;
            continue;
          }
        }

        await markPaymentProcessing(
          attempt.id,
          attempt.providerReference,
          attempt.providerReference,
          {
            reconciliation: true,
            reason: "verification_failed",
          },
        );
        unresolved += 1;
        continue;
      }

      const status = (verified.data.status ?? "").toUpperCase();
      const verifiedAmount = Number(verified.data.amount);
      const expectedAmount = toCurrencyAmount(attempt.amount);
      const amountMatches =
        Number.isFinite(verifiedAmount) &&
        Math.abs(verifiedAmount - expectedAmount) < 0.01;
      const currencyMatches =
        orderCurrencyUpper(verified.data.currency ?? "") ===
        orderCurrencyUpper(attempt.currency);

      if (!amountMatches || !currencyMatches) {
        const res = await markPaymentFailed(
          attempt.id,
          attempt.orderId,
          verified.data.tx_ref,
          {
            reconciliation: true,
            reason: "amount_or_currency_mismatch",
          },
          "RECONCILIATION_AMOUNT_OR_CURRENCY_MISMATCH",
        );
        if (res.transitioned) {
          failed += 1;
        } else {
          unresolved += 1;
        }
        continue;
      }

      if (isFailedPaymentStatus(status)) {
        const res = await markPaymentFailed(
          attempt.id,
          attempt.orderId,
          verified.data.tx_ref,
          {
            reconciliation: true,
            reason: "failed_provider_status",
            status,
          },
          `RECONCILIATION_CHAPA_STATUS_${status || "UNKNOWN"}`,
        );
        if (res.transitioned) {
          failed += 1;
        } else {
          unresolved += 1;
        }
        continue;
      }

      if (!isSuccessfulPaymentStatus(status)) {
        if (isStale) {
          const res = await markPaymentFailed(
            attempt.id,
            attempt.orderId,
            verified.data.tx_ref,
            {
              reconciliation: true,
              reason: "non_terminal_provider_status_stale",
              status,
            },
            "RECONCILIATION_EXPIRED",
          );
          if (res.transitioned) {
            failed += 1;
            continue;
          }
        }

        const nonTerminalStatus = isPendingPaymentStatus(status)
          ? PaymentAttemptStatus.PROCESSING
          : PaymentAttemptStatus.REQUIRES_ACTION;

        await markPaymentProcessing(
          attempt.id,
          verified.data.tx_ref,
          attempt.providerReference,
          {
            reconciliation: true,
            reason: "non_terminal_provider_status",
            status,
          },
          nonTerminalStatus,
        );

        unresolved += 1;
        continue;
      }

      await markOrderCaptured(
        attempt.orderId,
        attempt.id,
        verified.data.tx_ref,
        attempt.providerReference,
        {
          reconciliation: true,
          providerReference: attempt.providerReference,
          status,
        },
      );

      captured += 1;
    } catch {
      if (isStale) {
        try {
          const res = await markPaymentFailed(
            attempt.id,
            attempt.orderId,
            attempt.providerReference,
            { reconciliation: true, reason: "provider_error_stale" },
            "RECONCILIATION_PROVIDER_ERROR",
          );
          if (res.transitioned) {
            failed += 1;
            continue;
          }
        } catch {
          // Fall through to unresolved
        }
      }
      unresolved += 1;
    }
  }

  return {
    checked: attempts.length,
    captured,
    failed,
    unresolved,
  };
}

export async function cancelExpiredChapaTransactions(eventId?: string) {
  const attempts = await prisma.paymentAttempt.findMany({
    where: {
      provider: "CHAPA",
      providerReference: {
        not: null,
      },
      status: {
        in: ACTIVE_PAYMENT_ATTEMPT_STATUSES,
      },
      order: {
        eventId,
        status: {
          in: [OrderStatus.PENDING, OrderStatus.FAILED],
        },
        reservation: {
          status: ReservationStatus.EXPIRED,
        },
      },
    },
    orderBy: {
      createdAt: "asc",
    },
    take: 100,
  });

  let cancelled = 0;

  for (const attempt of attempts) {
    if (!attempt.providerReference) {
      continue;
    }

    let cancellationPayload: unknown;
    let shouldVoid = false;

    try {
      const cancellation = await cancelChapaTransaction(attempt.providerReference);
      cancellationPayload = cancellation;
      if (cancellation.status === "success") {
        shouldVoid = true;
      }
    } catch (error) {
      cancellationPayload = {
        error: error instanceof Error ? error.message : "unknown",
      };
    }

    if (!shouldVoid) {
      try {
        const verified = await verifyChapaPayment(attempt.providerReference);
        const status = (verified.data?.status ?? "").toUpperCase();
        if (verified.status === "success" && isSuccessfulPaymentStatus(status)) {
          continue;
        }
        cancellationPayload = {
          cancellation: cancellationPayload,
          verified,
        };
        shouldVoid =
          verified.status !== "success" || isFailedPaymentStatus(status);
      } catch {
        shouldVoid =
          Date.now() - attempt.createdAt.getTime() >= STALE_PENDING_PAYMENT_AGE_MS;
      }
    }

    if (!shouldVoid) {
      continue;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await lockOrderRow(tx, attempt.orderId);

      const [freshOrder, freshAttempt] = await Promise.all([
        tx.order.findUnique({
          where: { id: attempt.orderId },
          select: { status: true },
        }),
        tx.paymentAttempt.findUnique({
          where: { id: attempt.id },
          select: { status: true },
        }),
      ]);

      if (
        !freshOrder ||
        !freshAttempt ||
        freshOrder.status === OrderStatus.COMPLETED ||
        isTerminalPaymentAttemptStatus(freshAttempt.status)
      ) {
        return false;
      }

      await tx.paymentAttempt.update({
        where: {
          id: attempt.id,
        },
        data: {
          status: PaymentAttemptStatus.VOIDED,
          failureCode: "EXPIRED_RESERVATION_CANCELLED",
          callbackPayload: {
            source: "maintenance",
            cancellation: cancellationPayload,
          } as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.order.update({
        where: {
          id: attempt.orderId,
        },
        data: {
          status: OrderStatus.FAILED,
        },
      });

      return true;
    });

    if (updated) {
      cancelled += 1;
    }
  }

  return cancelled;
}

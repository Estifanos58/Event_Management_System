import {
  OrderStatus,
  PaymentAttemptStatus,
  Prisma,
  ReservationStatus,
} from "@prisma/client";
import { prisma } from "@/core/db/prisma";
import { getPaymentProviderAdapter } from "@/domains/payments/providers/registry";
import { ETHIOPIAN_PAYMENT_PROVIDERS } from "@/domains/payments/providers/types";
import {
  STALE_PENDING_PAYMENT_AGE_MS,
  isPaymentVerificationStale,
  markOrderCaptured,
  markPaymentFailed,
  markPaymentProcessing,
} from "@/domains/ticketing/payment-transitions";
import { lockOrderRow } from "@/domains/ticketing/inventory";
import {
  ACTIVE_PAYMENT_ATTEMPT_STATUSES,
  isFailedPaymentStatus,
  isPendingPaymentStatus,
  isSuccessfulPaymentStatus,
  isTerminalPaymentAttemptStatus,
  orderCurrencyUpper,
  toCurrencyAmount,
} from "@/domains/ticketing/schemas";
import type { PaymentReconciliationResult } from "@/domains/ticketing/types";

export async function reconcilePendingPayments(
  limit = 100,
  options?: {
    minAgeMs?: number;
  },
): Promise<PaymentReconciliationResult> {
  const minAgeMs = options?.minAgeMs ?? 0;
  const updatedBefore =
    minAgeMs > 0 ? new Date(Date.now() - minAgeMs) : undefined;

  const attempts = await prisma.paymentAttempt.findMany({
    where: {
      provider: {
        in: [...ETHIOPIAN_PAYMENT_PROVIDERS],
      },
      status: {
        in: ACTIVE_PAYMENT_ATTEMPT_STATUSES,
      },
      ...(updatedBefore
        ? {
            updatedAt: {
              lte: updatedBefore,
            },
          }
        : {}),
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
      const adapter = getPaymentProviderAdapter(attempt.provider);
      const verified = await adapter.verifyTransaction(attempt.providerReference);

      if (!verified.verified) {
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

      const status = (verified.status ?? "").toUpperCase();
      const expectedAmount = toCurrencyAmount(attempt.amount);
      const amountMatches =
        typeof verified.amount === "number" &&
        Number.isFinite(verified.amount) &&
        Math.abs(verified.amount - expectedAmount) < 0.01;
      const currencyMatches =
        orderCurrencyUpper(verified.currency ?? "") ===
        orderCurrencyUpper(attempt.currency);
      const txRef = verified.txRef ?? attempt.providerReference;

      if (!amountMatches || !currencyMatches) {
        const res = await markPaymentFailed(
          attempt.id,
          attempt.orderId,
          txRef,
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
          txRef,
          {
            reconciliation: true,
            reason: "failed_provider_status",
            status,
          },
          `RECONCILIATION_${attempt.provider}_STATUS_${status || "UNKNOWN"}`,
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
            txRef,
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
          txRef,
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
        txRef,
        attempt.providerReference,
        {
          reconciliation: true,
          provider: attempt.provider,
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
      provider: {
        in: [...ETHIOPIAN_PAYMENT_PROVIDERS],
      },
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

    const adapter = getPaymentProviderAdapter(attempt.provider);
    let cancellationPayload: unknown;
    let shouldVoid = false;

    if (adapter.cancelTransaction) {
      try {
        const cancellation = await adapter.cancelTransaction(attempt.providerReference);
        cancellationPayload = cancellation.rawResponse;
        if (cancellation.cancelled) {
          shouldVoid = true;
        }
      } catch (error) {
        cancellationPayload = {
          error: error instanceof Error ? error.message : "unknown",
        };
      }
    }

    if (!shouldVoid) {
      try {
        const verified = await adapter.verifyTransaction(attempt.providerReference);
        const status = (verified.status ?? "").toUpperCase();
        if (verified.verified && isSuccessfulPaymentStatus(status)) {
          continue;
        }
        cancellationPayload = {
          cancellation: cancellationPayload,
          verified: verified.rawResponse,
        };
        shouldVoid = !verified.verified || isFailedPaymentStatus(status);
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
        where: { id: attempt.id },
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
        where: { id: attempt.orderId },
        data: { status: OrderStatus.FAILED },
      });

      return true;
    });

    if (updated) {
      cancelled += 1;
    }
  }

  return cancelled;
}

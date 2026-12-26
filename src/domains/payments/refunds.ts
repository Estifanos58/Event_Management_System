import {
  EventSessionStatus,
  EventStatus,
  NotificationType,
  OrderStatus,
  PaymentAttemptStatus,
  Prisma,
  RefundStatus,
  ScopeType,
  TicketStatus,
} from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { verifyChapaRefund } from "@/core/chapa/client";
import { prisma } from "@/core/db/prisma";
import { enqueueSystemNotification } from "@/domains/notifications/service";
import { normalizeCurrencyCode } from "@/domains/payments/currency";
import { getPaymentProviderAdapter } from "@/domains/payments/providers/registry";
import {
  EPSILON,
  buildRefundProviderReference,
  lockOrderRowForFinance,
  mapChapaRefundStatus,
  normalizeOptionalText,
  now,
  parseExecuteOrderRefundInput,
  requireFinancePermission,
  roundCurrency,
  toDecimalNumber,
} from "@/domains/payments/schemas";
import type {
  ExecuteOrderRefundInput,
  OrderRefundPolicyDecision,
  RefundReconciliationResult,
} from "@/domains/payments/types";
import { TicketingDomainError } from "@/domains/ticketing/errors";

const STALE_REQUESTED_REFUND_GRACE_MS = 5 * 60 * 1000;

export function computeRefundPolicyDecision(input: {
  orderId: string;
  currency: string;
  orderTotalAmount: number;
  refundedAmount: number;
  committedAmount: number;
  eventStatus: EventStatus;
  eventStartAt: Date;
  totalSessions: number;
  cancelledSessions: number;
  nowDate?: Date;
}): OrderRefundPolicyDecision & { committedRemaining: number; policyCommittedRemaining: number } {
  const current = input.nowDate ?? now();
  const orderTotalAmount = roundCurrency(input.orderTotalAmount);
  const refundedAmount = roundCurrency(input.refundedAmount);
  const committedAmount = roundCurrency(input.committedAmount);
  const refundableRemaining = roundCurrency(Math.max(0, orderTotalAmount - refundedAmount));
  const committedRemaining = roundCurrency(Math.max(0, orderTotalAmount - committedAmount));

  let policyWindow: OrderRefundPolicyDecision["policyWindow"] = "NONE";
  let policyPercent = 0;
  let reasonCode = "REFUND_WINDOW_CLOSED";

  const hoursUntilStart = (input.eventStartAt.getTime() - current.getTime()) / (60 * 60 * 1000);

  if (input.eventStatus === EventStatus.CANCELLED || input.eventStatus === EventStatus.POSTPONED) {
    policyWindow = "FULL";
    policyPercent = 100;
    reasonCode = "EVENT_STATUS_REFUND_FULL";
  } else if (hoursUntilStart >= 72) {
    policyWindow = "FULL";
    policyPercent = 100;
    reasonCode = "REFUND_WINDOW_FULL";
  } else if (hoursUntilStart >= 24) {
    policyWindow = "PARTIAL";
    policyPercent = 50;
    reasonCode = "REFUND_WINDOW_PARTIAL";
  }

  if (
    input.totalSessions > 0 &&
    input.cancelledSessions > 0 &&
    input.eventStatus !== EventStatus.CANCELLED
  ) {
    if (input.cancelledSessions >= input.totalSessions) {
      policyWindow = "FULL";
      policyPercent = 100;
      reasonCode = "SESSIONS_CANCELLED_FULL";
    } else {
      const sessionPartialPercent = Math.max(
        1,
        Math.min(99, Math.round((input.cancelledSessions / input.totalSessions) * 100)),
      );

      if (sessionPartialPercent > policyPercent) {
        policyWindow = "PARTIAL";
        policyPercent = sessionPartialPercent;
        reasonCode = "SESSIONS_CANCELLED_PARTIAL";
      }
    }
  }

  const policyEligibleAmount = roundCurrency((orderTotalAmount * policyPercent) / 100);
  const policyEligibleRemaining = roundCurrency(
    Math.max(0, policyEligibleAmount - refundedAmount),
  );
  const policyCommittedRemaining = roundCurrency(
    Math.max(0, policyEligibleAmount - committedAmount),
  );
  const maxRefundAmount = roundCurrency(
    Math.max(0, Math.min(refundableRemaining, policyEligibleRemaining)),
  );

  return {
    orderId: input.orderId,
    currency: normalizeCurrencyCode(input.currency),
    orderTotalAmount,
    refundedAmount,
    refundableRemaining,
    policyWindow,
    policyPercent,
    reasonCode,
    maxRefundAmount,
    hoursUntilStart,
    sessionCancellation: {
      totalSessions: input.totalSessions,
      cancelledSessions: input.cancelledSessions,
    },
    committedRemaining,
    policyCommittedRemaining,
  };
}

export async function applyRefundCompletionSideEffects(
  tx: Prisma.TransactionClient,
  input: {
    orderId: string;
    paymentAttemptId: string;
    orderTotalAmount: number;
  },
) {
  const completedRefundAggregate = await tx.refund.aggregate({
    where: {
      orderId: input.orderId,
      status: RefundStatus.COMPLETED,
    },
    _sum: {
      amount: true,
    },
  });

  const totalRefunded = roundCurrency(toDecimalNumber(completedRefundAggregate._sum.amount));
  const fullyRefunded = totalRefunded >= input.orderTotalAmount - EPSILON;

  if (fullyRefunded) {
    await tx.paymentAttempt.update({
      where: {
        id: input.paymentAttemptId,
      },
      data: {
        status: PaymentAttemptStatus.REFUNDED,
      },
    });

    await tx.ticket.updateMany({
      where: {
        orderId: input.orderId,
        status: {
          in: [TicketStatus.VALID, TicketStatus.CANCELLED],
        },
      },
      data: {
        status: TicketStatus.REFUNDED,
      },
    });
  }

  return {
    totalRefunded,
    fullyRefunded,
  };
}

async function evaluateRefundPolicyForOrder(
  eventId: string,
  orderId: string,
  dbClient: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const order = await dbClient.order.findFirst({
    where: {
      id: orderId,
      eventId,
    },
    select: {
      id: true,
      status: true,
      totalAmount: true,
      currency: true,
      event: {
        select: {
          id: true,
          status: true,
          startAt: true,
        },
      },
    },
  });

  if (!order) {
    throw new TicketingDomainError(404, "RESERVATION_NOT_FOUND", "Order not found.");
  }

  if (order.status !== OrderStatus.COMPLETED) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "Refund policy applies only to completed orders.",
    );
  }

  const [completedRefundAggregate, committedRefundAggregate, totalSessions, cancelledSessions] =
    await Promise.all([
      dbClient.refund.aggregate({
        where: {
          orderId,
          status: RefundStatus.COMPLETED,
        },
        _sum: {
          amount: true,
        },
      }),
      dbClient.refund.aggregate({
        where: {
          orderId,
          status: {
            in: [RefundStatus.REQUESTED, RefundStatus.PROCESSING, RefundStatus.COMPLETED],
          },
        },
        _sum: {
          amount: true,
        },
      }),
      dbClient.eventSession.count({
        where: {
          eventId,
        },
      }),
      dbClient.eventSession.count({
        where: {
          eventId,
          status: EventSessionStatus.CANCELLED,
        },
      }),
    ]);

  return computeRefundPolicyDecision({
    orderId: order.id,
    currency: normalizeCurrencyCode(order.currency),
    orderTotalAmount: toDecimalNumber(order.totalAmount),
    refundedAmount: toDecimalNumber(completedRefundAggregate._sum.amount),
    committedAmount: toDecimalNumber(committedRefundAggregate._sum.amount),
    eventStatus: order.event.status,
    eventStartAt: order.event.startAt,
    totalSessions,
    cancelledSessions,
  });
}

export async function getOrderRefundPolicyDecision(
  eventId: string,
  orderId: string,
): Promise<OrderRefundPolicyDecision> {
  await requireFinancePermission(eventId, "finance.refund.policy.read");
  const decision = await evaluateRefundPolicyForOrder(eventId, orderId);

  return {
    orderId: decision.orderId,
    currency: decision.currency,
    orderTotalAmount: decision.orderTotalAmount,
    refundedAmount: decision.refundedAmount,
    refundableRemaining: decision.refundableRemaining,
    policyWindow: decision.policyWindow,
    policyPercent: decision.policyPercent,
    reasonCode: decision.reasonCode,
    maxRefundAmount: decision.maxRefundAmount,
    hoursUntilStart: decision.hoursUntilStart,
    sessionCancellation: decision.sessionCancellation,
  };
}

export async function executeOrderRefund(
  eventId: string,
  orderId: string,
  input: ExecuteOrderRefundInput,
) {
  const parsedInput = parseExecuteOrderRefundInput(input);
  const { session } = await requireFinancePermission(
    eventId,
    "finance.refund.execute",
    parsedInput.overridePolicy,
  );

  // Step 1: Lock order row, verify currency alignment & committed balance,
  // and atomically reserve the Refund row before calling external provider.
  const reserved = await prisma.$transaction(async (tx) => {
    await lockOrderRowForFinance(tx, orderId);

    const order = await tx.order.findFirst({
      where: {
        id: orderId,
        eventId,
      },
      select: {
        id: true,
        buyerUserId: true,
        totalAmount: true,
        currency: true,
        event: {
          select: {
            title: true,
          },
        },
        paymentAttempts: {
          where: {
            status: {
              in: [PaymentAttemptStatus.CAPTURED, PaymentAttemptStatus.REFUNDED],
            },
          },
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
          select: {
            id: true,
            status: true,
            currency: true,
            provider: true,
            providerReference: true,
          },
        },
      },
    });

    if (!order) {
      throw new TicketingDomainError(404, "RESERVATION_NOT_FOUND", "Order not found.");
    }

    const paymentAttempt = order.paymentAttempts[0];

    if (!paymentAttempt) {
      throw new TicketingDomainError(
        409,
        "INVALID_STATE",
        "Refund requires a captured payment attempt.",
      );
    }

    const normalizedOrderCurrency = normalizeCurrencyCode(order.currency);
    const normalizedAttemptCurrency = normalizeCurrencyCode(paymentAttempt.currency);

    if (normalizedOrderCurrency !== normalizedAttemptCurrency) {
      throw new TicketingDomainError(
        422,
        "UNPROCESSABLE_TICKETING",
        `Refund aborted due to currency mismatch between order (${normalizedOrderCurrency}) and payment attempt (${normalizedAttemptCurrency}).`,
      );
    }

    const policy = await evaluateRefundPolicyForOrder(eventId, orderId, tx);
    const defaultRemaining = parsedInput.overridePolicy
      ? policy.committedRemaining
      : Math.min(policy.committedRemaining, policy.policyCommittedRemaining);
    const requestedAmount = roundCurrency(parsedInput.amount ?? defaultRemaining);

    if (requestedAmount <= 0 || policy.committedRemaining <= 0) {
      throw new TicketingDomainError(
        409,
        "INVALID_STATE",
        "No refundable amount is currently available for this order.",
      );
    }

    if (requestedAmount > policy.committedRemaining + EPSILON) {
      throw new TicketingDomainError(
        422,
        "UNPROCESSABLE_TICKETING",
        "Requested refund amount exceeds remaining refundable balance (including pending refunds).",
      );
    }

    if (
      !parsedInput.overridePolicy &&
      requestedAmount > policy.policyCommittedRemaining + EPSILON
    ) {
      throw new TicketingDomainError(
        422,
        "UNPROCESSABLE_TICKETING",
        "Requested refund amount exceeds policy-allowed amount.",
      );
    }

    if (paymentAttempt.provider !== "FREE") {
      const adapter = getPaymentProviderAdapter(paymentAttempt.provider);
      if (!adapter.supportsRefunds || !adapter.initiateRefund) {
        throw new TicketingDomainError(
          422,
          "UNPROCESSABLE_TICKETING",
          `Provider ${paymentAttempt.provider} does not support automated API refunds; handle disbursement offline before recording settlement adjustment.`,
        );
      }
    }

    const requestedRefund = await tx.refund.create({
      data: {
        orderId: order.id,
        paymentAttemptId: paymentAttempt.id,
        amount: requestedAmount,
        currency: normalizedOrderCurrency,
        reason: parsedInput.reason,
        status: RefundStatus.REQUESTED,
        requestedBy: session.user.id,
      },
    });

    return {
      order,
      normalizedOrderCurrency,
      paymentAttempt,
      policy,
      requestedAmount,
      orderTotalAmount: roundCurrency(toDecimalNumber(order.totalAmount)),
      requestedRefund,
    };
  });

  // Step 2: Call payment provider outside row lock, with complete exception recovery so a failing
  // provider call transitions the refund cleanly to FAILED instead of staying REQUESTED.
  let resolvedStatus: RefundStatus = RefundStatus.COMPLETED;
  let providerStatus: string | undefined;
  let providerRefundReference: string | undefined;
  let providerResponse: Prisma.InputJsonValue | undefined;
  let failureCode: string | undefined;

  if (reserved.paymentAttempt.provider !== "FREE") {
    const adapter = getPaymentProviderAdapter(reserved.paymentAttempt.provider);

    if (!reserved.paymentAttempt.providerReference) {
      resolvedStatus = RefundStatus.FAILED;
      failureCode = `${adapter.id}_REFUND_TX_REF_MISSING`;
    } else if (!adapter.initiateRefund) {
      resolvedStatus = RefundStatus.FAILED;
      failureCode = `${adapter.id}_REFUND_UNSUPPORTED`;
    } else {
      const refundReference = buildRefundProviderReference(reserved.requestedRefund.id);

      try {
        const initiated = await adapter.initiateRefund({
          txRef: reserved.paymentAttempt.providerReference,
          refundReference,
          amountFormatted: reserved.requestedAmount.toFixed(2),
          reason: parsedInput.reason,
          meta: {
            order_id: reserved.order.id,
            refund_id: reserved.requestedRefund.id,
            event_id: eventId,
          },
        });

        providerResponse = initiated.rawResponse as Prisma.InputJsonValue;

        if (!initiated.initiated) {
          resolvedStatus = RefundStatus.FAILED;
          failureCode = `${adapter.id}_REFUND_INIT_FAILED`;
        } else {
          providerRefundReference = normalizeOptionalText(initiated.providerRefundReference);
          providerStatus = normalizeOptionalText(initiated.providerStatus);
          resolvedStatus = mapChapaRefundStatus(providerStatus);

          if (providerRefundReference && adapter.verifyRefund) {
            try {
              const verifiedRefund = await adapter.verifyRefund(providerRefundReference);
              providerResponse = verifiedRefund.rawResponse as Prisma.InputJsonValue;

              if (verifiedRefund.verified && verifiedRefund.providerStatus) {
                providerStatus = normalizeOptionalText(verifiedRefund.providerStatus);
                resolvedStatus = mapChapaRefundStatus(providerStatus);
              }
            } catch {
              resolvedStatus = RefundStatus.PROCESSING;
            }
          } else {
            resolvedStatus = RefundStatus.PROCESSING;
          }
        }
      } catch (error) {
        resolvedStatus = RefundStatus.FAILED;
        failureCode = `${adapter.id}_REFUND_REQUEST_ERROR`;
        providerResponse = {
          error: error instanceof Error ? error.message : "Provider refund request failed.",
        } as Prisma.InputJsonValue;
      }
    }
  }

  // Step 3: Finalize refund & completion side-effects under order row lock.
  const result = await prisma.$transaction(async (tx) => {
    await lockOrderRowForFinance(tx, reserved.order.id);

    const refund = await tx.refund.update({
      where: {
        id: reserved.requestedRefund.id,
      },
      data: {
        status: resolvedStatus,
        providerRefundReference,
        providerStatus,
        providerResponse,
        failureCode,
        completedAt: resolvedStatus === RefundStatus.COMPLETED ? now() : null,
      },
    });

    const sideEffects =
      resolvedStatus === RefundStatus.COMPLETED
        ? await applyRefundCompletionSideEffects(tx, {
            orderId: reserved.order.id,
            paymentAttemptId: reserved.paymentAttempt.id,
            orderTotalAmount: reserved.orderTotalAmount,
          })
        : {
            totalRefunded: roundCurrency(
              toDecimalNumber(
                (
                  await tx.refund.aggregate({
                    where: {
                      orderId: reserved.order.id,
                      status: RefundStatus.COMPLETED,
                    },
                    _sum: {
                      amount: true,
                    },
                  })
                )._sum.amount,
              ),
            ),
            fullyRefunded: false,
          };

    return {
      refund,
      totalRefunded: sideEffects.totalRefunded,
      fullyRefunded: sideEffects.fullyRefunded,
    };
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: parsedInput.overridePolicy
      ? "finance.refund.override.processed"
      : "finance.refund.processed",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Refund",
    targetId: result.refund.id,
    reason: parsedInput.reason,
    newValue: {
      orderId,
      amount: reserved.requestedAmount,
      currency: reserved.normalizedOrderCurrency,
      policyWindow: reserved.policy.policyWindow,
      policyPercent: reserved.policy.policyPercent,
      policyMaxRefundAmount: reserved.policy.maxRefundAmount,
      overridePolicy: parsedInput.overridePolicy,
      overrideReasonCode: parsedInput.overrideReasonCode,
      provider: reserved.paymentAttempt.provider,
      providerReference: reserved.paymentAttempt.providerReference,
      providerRefundReference,
      providerStatus,
      failureCode,
      totalRefunded: result.totalRefunded,
      fullyRefunded: result.fullyRefunded,
    },
  });

  if (result.refund.status === RefundStatus.COMPLETED) {
    void enqueueSystemNotification({
      eventId,
      userIds: [reserved.order.buyerUserId],
      type: NotificationType.REFUND_COMPLETED,
      subject: `Refund processed for ${reserved.order.event.title}`,
      content: "Your refund has been completed and reflected in your payment record.",
      idempotencyKeyBase: `txn:refund-completed:${result.refund.id}`,
      metadata: {
        refundId: result.refund.id,
        orderId,
        eventTitle: reserved.order.event.title,
        amount: reserved.requestedAmount,
        currency: reserved.normalizedOrderCurrency,
        reason: parsedInput.reason,
        policyWindow: reserved.policy.policyWindow,
        totalRefunded: result.totalRefunded,
        fullyRefunded: result.fullyRefunded,
        providerRefundReference,
      },
      maxAttempts: 6,
    }).catch((error) => {
      console.warn("Failed to enqueue refund notification", {
        eventId,
        orderId,
        refundId: result.refund.id,
        error: error instanceof Error ? error.message : "unknown",
      });
    });
  }

  return {
    refund: result.refund,
    policy: {
      orderId: reserved.policy.orderId,
      currency: reserved.policy.currency,
      orderTotalAmount: reserved.policy.orderTotalAmount,
      refundedAmount: reserved.policy.refundedAmount,
      refundableRemaining: reserved.policy.refundableRemaining,
      policyWindow: reserved.policy.policyWindow,
      policyPercent: reserved.policy.policyPercent,
      reasonCode: reserved.policy.reasonCode,
      maxRefundAmount: reserved.policy.maxRefundAmount,
      hoursUntilStart: reserved.policy.hoursUntilStart,
      sessionCancellation: reserved.policy.sessionCancellation,
    },
    totalRefunded: result.totalRefunded,
    fullyRefunded: result.fullyRefunded,
  };
}

export async function reconcilePendingRefunds(
  limit = 100,
  options?: {
    minAgeMs?: number;
  },
): Promise<RefundReconciliationResult> {
  const minAgeMs = options?.minAgeMs ?? 0;
  const createdBefore =
    minAgeMs > 0 ? new Date(Date.now() - minAgeMs) : undefined;

  const refunds = await prisma.refund.findMany({
    where: {
      status: {
        in: [RefundStatus.PROCESSING, RefundStatus.REQUESTED],
      },
      ...(createdBefore
        ? {
            createdAt: {
              lte: createdBefore,
            },
          }
        : {}),
      paymentAttempt: {
        provider: "CHAPA",
      },
    },
    orderBy: {
      createdAt: "asc",
    },
    take: limit,
    include: {
      order: {
        select: {
          id: true,
          totalAmount: true,
        },
      },
    },
  });

  let completed = 0;
  let failed = 0;
  let processing = 0;

  for (const refund of refunds) {
    if (!refund.providerRefundReference) {
      const ageMs = Date.now() - refund.createdAt.getTime();
      if (refund.status === RefundStatus.REQUESTED && ageMs >= STALE_REQUESTED_REFUND_GRACE_MS) {
        const recovered = await prisma.$transaction(async (tx) => {
          await lockOrderRowForFinance(tx, refund.orderId);
          const fresh = await tx.refund.findUnique({
            where: { id: refund.id },
            select: { status: true, providerRefundReference: true },
          });

          if (
            !fresh ||
            fresh.status !== RefundStatus.REQUESTED ||
            fresh.providerRefundReference
          ) {
            return false;
          }

          await tx.refund.update({
            where: { id: refund.id },
            data: {
              status: RefundStatus.FAILED,
              failureCode: "CHAPA_REFUND_INTERRUPTED",
            },
          });

          return true;
        });

        if (recovered) {
          failed += 1;
          continue;
        }
      }

      processing += 1;
      continue;
    }

    try {
      const verified = await verifyChapaRefund(refund.providerRefundReference);

      if (verified.status !== "success" || !verified.data) {
        processing += 1;
        continue;
      }

      const providerStatus = normalizeOptionalText(verified.data.status);
      const nextStatus = mapChapaRefundStatus(providerStatus);

      if (nextStatus === RefundStatus.PROCESSING) {
        await prisma.refund.update({
          where: {
            id: refund.id,
          },
          data: {
            providerStatus,
            providerResponse: verified as unknown as Prisma.InputJsonValue,
          },
        });

        processing += 1;
        continue;
      }

      const result = await prisma.$transaction(async (tx) => {
        await lockOrderRowForFinance(tx, refund.orderId);

        const fresh = await tx.refund.findUnique({
          where: { id: refund.id },
          select: { status: true },
        });

        if (
          !fresh ||
          fresh.status === RefundStatus.COMPLETED ||
          fresh.status === RefundStatus.FAILED
        ) {
          return {
            alreadyFinalized: true as const,
            status: fresh?.status ?? refund.status,
          };
        }

        const updatedRefund = await tx.refund.update({
          where: {
            id: refund.id,
          },
          data: {
            status: nextStatus,
            providerStatus,
            providerResponse: verified as unknown as Prisma.InputJsonValue,
            failureCode:
              nextStatus === RefundStatus.FAILED
                ? `CHAPA_REFUND_${providerStatus ?? "UNKNOWN"}`
                : null,
            completedAt: nextStatus === RefundStatus.COMPLETED ? now() : null,
          },
        });

        if (nextStatus === RefundStatus.COMPLETED) {
          await applyRefundCompletionSideEffects(tx, {
            orderId: refund.orderId,
            paymentAttemptId: refund.paymentAttemptId,
            orderTotalAmount: roundCurrency(toDecimalNumber(refund.order.totalAmount)),
          });
        }

        return {
          alreadyFinalized: false as const,
          status: updatedRefund.status,
        };
      });

      if (result.status === RefundStatus.COMPLETED && !result.alreadyFinalized) {
        completed += 1;
      } else if (result.status === RefundStatus.FAILED && !result.alreadyFinalized) {
        failed += 1;
      } else {
        processing += 1;
      }
    } catch {
      processing += 1;
    }
  }

  return {
    checked: refunds.length,
    completed,
    failed,
    processing,
  };
}

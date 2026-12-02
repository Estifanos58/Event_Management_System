import {
  OrderStatus,
  PaymentAttemptStatus,
  PayoutStatus,
  RefundStatus,
  ScopeType,
  SettlementStatus,
} from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { prisma } from "@/core/db/prisma";
import {
  assertValidPeriod,
  loadEventFinanceContext,
  now,
  parseCreateSettlementInput,
  parseFinancialReconciliationReportInput,
  parseSchedulePayoutInput,
  parseTransitionPayoutInput,
  payoutTransitionMap,
  requireFinancePermission,
  roundCurrency,
  toDecimalNumber,
} from "@/domains/payments/schemas";
import type {
  CreateSettlementInput,
  FinancialReconciliationReport,
  FinancialReconciliationReportInput,
  SchedulePayoutInput,
  TransitionPayoutInput,
} from "@/domains/payments/types";
import { TicketingDomainError } from "@/domains/ticketing/errors";

export async function createSettlementRecord(
  eventId: string,
  input: CreateSettlementInput,
) {
  const parsedInput = parseCreateSettlementInput(input);
  const { session } = await requireFinancePermission(
    eventId,
    "finance.settlement.create",
  );
  const event = await loadEventFinanceContext(eventId);

  const periodStart = parsedInput.periodStart ?? event.startAt;
  const periodEnd =
    parsedInput.periodEnd ?? new Date(Math.min(now().getTime(), event.endAt.getTime()));
  assertValidPeriod(periodStart, periodEnd);

  const existing = await prisma.settlement.findFirst({
    where: {
      eventId,
      periodStart,
      periodEnd,
    },
  });

  if (existing) {
    return {
      settlement: existing,
      reused: true,
    };
  }

  const [orderAggregate, refundAggregate, currencySample] = await Promise.all([
    prisma.order.aggregate({
      where: {
        eventId,
        status: OrderStatus.COMPLETED,
        completedAt: {
          gte: periodStart,
          lte: periodEnd,
        },
      },
      _sum: {
        totalAmount: true,
        taxAmount: true,
        feeAmount: true,
      },
      _count: {
        _all: true,
      },
    }),
    prisma.refund.aggregate({
      where: {
        order: {
          eventId,
        },
        status: RefundStatus.COMPLETED,
        completedAt: {
          gte: periodStart,
          lte: periodEnd,
        },
      },
      _sum: {
        amount: true,
      },
    }),
    prisma.order.findFirst({
      where: {
        eventId,
      },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        currency: true,
      },
    }),
  ]);

  const grossAmount = roundCurrency(toDecimalNumber(orderAggregate._sum.totalAmount));
  const taxAmount = roundCurrency(toDecimalNumber(orderAggregate._sum.taxAmount));
  const platformFeeAmount = roundCurrency(toDecimalNumber(orderAggregate._sum.feeAmount));
  const refundAmount = roundCurrency(toDecimalNumber(refundAggregate._sum.amount));
  const processorFeeRateBps = parsedInput.processorFeeRateBps ?? 0;
  const processorFeeAmount = roundCurrency(grossAmount * (processorFeeRateBps / 10_000));
  const netAmount = roundCurrency(
    Math.max(0, grossAmount - taxAmount - platformFeeAmount - processorFeeAmount - refundAmount),
  );
  const currency = currencySample?.currency ?? "USD";
  const settlementStatus =
    periodEnd.getTime() <= now().getTime() ? SettlementStatus.READY : SettlementStatus.PENDING;

  const settlement = await prisma.settlement.create({
    data: {
      orgId: event.orgId,
      eventId,
      grossAmount,
      taxAmount,
      platformFeeAmount,
      processorFeeAmount,
      netAmount,
      currency,
      status: settlementStatus,
      periodStart,
      periodEnd,
    },
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "finance.settlement.created",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Settlement",
    targetId: settlement.id,
    newValue: {
      periodStart: settlement.periodStart.toISOString(),
      periodEnd: settlement.periodEnd.toISOString(),
      grossAmount,
      taxAmount,
      platformFeeAmount,
      processorFeeAmount,
      refundAmount,
      netAmount,
      currency,
      orderCount: orderAggregate._count._all,
    },
  });

  return {
    settlement,
    reused: false,
  };
}

export async function scheduleEventPayout(eventId: string, input: SchedulePayoutInput) {
  const parsedInput = parseSchedulePayoutInput(input);
  const { session } = await requireFinancePermission(eventId, "finance.payout.schedule");
  const event = await loadEventFinanceContext(eventId);

  const settlements = await prisma.settlement.findMany({
    where: {
      orgId: event.orgId,
      eventId,
      status: SettlementStatus.READY,
      payoutId: null,
      ...(parsedInput.settlementIds
        ? {
            id: {
              in: parsedInput.settlementIds,
            },
          }
        : {}),
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  if (settlements.length === 0) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "No READY settlements available for payout scheduling.",
    );
  }

  const currencySet = new Set(settlements.map((settlement) => settlement.currency));

  if (currencySet.size > 1) {
    throw new TicketingDomainError(
      422,
      "UNPROCESSABLE_TICKETING",
      "All settlements in a payout batch must share the same currency.",
    );
  }

  const amount = roundCurrency(
    settlements.reduce((sum, settlement) => sum + toDecimalNumber(settlement.netAmount), 0),
  );

  const payout = await prisma.$transaction(async (tx) => {
    const createdPayout = await tx.payout.create({
      data: {
        orgId: event.orgId,
        amount,
        currency: settlements[0].currency,
        status: PayoutStatus.SCHEDULED,
        reference: parsedInput.reference,
      },
    });

    await tx.settlement.updateMany({
      where: {
        id: {
          in: settlements.map((settlement) => settlement.id),
        },
      },
      data: {
        payoutId: createdPayout.id,
      },
    });

    return createdPayout;
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "finance.payout.scheduled",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Payout",
    targetId: payout.id,
    newValue: {
      settlementIds: settlements.map((settlement) => settlement.id),
      settlementCount: settlements.length,
      amount,
      currency: payout.currency,
      reference: payout.reference,
    },
  });

  return {
    payout,
    settlements,
  };
}

export async function transitionEventPayoutStatus(
  eventId: string,
  payoutId: string,
  input: TransitionPayoutInput,
) {
  const parsedInput = parseTransitionPayoutInput(input);
  const { session } = await requireFinancePermission(eventId, "finance.payout.transition");
  const event = await loadEventFinanceContext(eventId);

  const payout = await prisma.payout.findUnique({
    where: {
      id: payoutId,
    },
    include: {
      settlements: {
        select: {
          id: true,
          eventId: true,
          status: true,
        },
      },
    },
  });

  if (!payout || payout.orgId !== event.orgId) {
    throw new TicketingDomainError(404, "RESERVATION_NOT_FOUND", "Payout not found.");
  }

  if (
    payout.settlements.length === 0 ||
    payout.settlements.some((settlement) => settlement.eventId !== eventId)
  ) {
    throw new TicketingDomainError(
      422,
      "UNPROCESSABLE_TICKETING",
      "Payout does not belong to the requested event settlement scope.",
    );
  }

  if (payout.status === parsedInput.nextStatus) {
    return payout;
  }

  const allowedNextStatuses = payoutTransitionMap[payout.status] ?? [];

  if (!allowedNextStatuses.includes(parsedInput.nextStatus)) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      `Payout transition ${payout.status} -> ${parsedInput.nextStatus} is not allowed.`,
    );
  }

  const updatedPayout = await prisma.$transaction(async (tx) => {
    const nextPayout = await tx.payout.update({
      where: {
        id: payout.id,
      },
      data: {
        status: parsedInput.nextStatus,
        reference: parsedInput.reference ?? payout.reference,
        paidAt: parsedInput.nextStatus === PayoutStatus.SETTLED ? now() : payout.paidAt,
      },
    });

    if (parsedInput.nextStatus === PayoutStatus.SETTLED) {
      await tx.settlement.updateMany({
        where: {
          id: {
            in: payout.settlements.map((settlement) => settlement.id),
          },
        },
        data: {
          status: SettlementStatus.PAID,
        },
      });
    }

    if (parsedInput.nextStatus === PayoutStatus.FAILED) {
      await tx.settlement.updateMany({
        where: {
          id: {
            in: payout.settlements.map((settlement) => settlement.id),
          },
        },
        data: {
          status: SettlementStatus.READY,
          payoutId: null,
        },
      });
    }

    return nextPayout;
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "finance.payout.transitioned",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Payout",
    targetId: payout.id,
    reason: parsedInput.reason,
    oldValue: {
      status: payout.status,
    },
    newValue: {
      status: updatedPayout.status,
      paidAt: updatedPayout.paidAt?.toISOString() ?? null,
      reference: updatedPayout.reference,
      settlementIds: payout.settlements.map((settlement) => settlement.id),
    },
  });

  return updatedPayout;
}

export async function getFinancialReconciliationReport(
  eventId: string,
  input: FinancialReconciliationReportInput,
): Promise<FinancialReconciliationReport> {
  const parsedInput = parseFinancialReconciliationReportInput(input);
  await requireFinancePermission(eventId, "finance.reconciliation.report.read");
  const event = await loadEventFinanceContext(eventId);

  const periodStart = parsedInput.periodStart ?? event.startAt;
  const periodEnd = parsedInput.periodEnd ?? now();
  assertValidPeriod(periodStart, periodEnd);

  const periodFilter = {
    gte: periodStart,
    lte: periodEnd,
  };

  const [
    completedOrderAggregate,
    capturedPaymentAggregate,
    failedPaymentCount,
    completedRefundAggregate,
    settlements,
    payouts,
    disputesByStatus,
  ] = await Promise.all([
    prisma.order.aggregate({
      where: {
        eventId,
        status: OrderStatus.COMPLETED,
        completedAt: periodFilter,
      },
      _count: {
        _all: true,
      },
      _sum: {
        subtotalAmount: true,
        taxAmount: true,
        feeAmount: true,
        discountAmount: true,
        totalAmount: true,
      },
    }),
    prisma.paymentAttempt.aggregate({
      where: {
        order: {
          eventId,
        },
        status: {
          in: [PaymentAttemptStatus.CAPTURED, PaymentAttemptStatus.REFUNDED],
        },
        updatedAt: periodFilter,
      },
      _count: {
        _all: true,
      },
      _sum: {
        amount: true,
      },
    }),
    prisma.paymentAttempt.count({
      where: {
        order: {
          eventId,
        },
        status: PaymentAttemptStatus.FAILED,
        updatedAt: periodFilter,
      },
    }),
    prisma.refund.aggregate({
      where: {
        order: {
          eventId,
        },
        status: RefundStatus.COMPLETED,
        completedAt: periodFilter,
      },
      _count: {
        _all: true,
      },
      _sum: {
        amount: true,
      },
    }),
    prisma.settlement.findMany({
      where: {
        eventId,
        periodStart: {
          gte: periodStart,
        },
        periodEnd: {
          lte: periodEnd,
        },
      },
      select: {
        id: true,
        status: true,
        netAmount: true,
      },
    }),
    prisma.payout.findMany({
      where: {
        orgId: event.orgId,
        settlements: {
          some: {
            eventId,
          },
        },
        createdAt: periodFilter,
      },
      select: {
        id: true,
        status: true,
        amount: true,
      },
    }),
    prisma.riskCase.groupBy({
      by: ["status"],
      where: {
        eventId,
        source: "PAYMENT_DISPUTE",
        createdAt: periodFilter,
      },
      _count: {
        _all: true,
      },
    }),
  ]);

  const completedOrderTotals = {
    subtotal: roundCurrency(toDecimalNumber(completedOrderAggregate._sum.subtotalAmount)),
    tax: roundCurrency(toDecimalNumber(completedOrderAggregate._sum.taxAmount)),
    fee: roundCurrency(toDecimalNumber(completedOrderAggregate._sum.feeAmount)),
    discount: roundCurrency(toDecimalNumber(completedOrderAggregate._sum.discountAmount)),
    total: roundCurrency(toDecimalNumber(completedOrderAggregate._sum.totalAmount)),
  };
  const capturedPaymentAmount = roundCurrency(toDecimalNumber(capturedPaymentAggregate._sum.amount));
  const completedRefundAmount = roundCurrency(toDecimalNumber(completedRefundAggregate._sum.amount));

  const settlementStatusBreakdown = settlements.reduce<Record<string, number>>(
    (acc, settlement) => {
      const key = settlement.status;
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    },
    {},
  );
  const payoutStatusBreakdown = payouts.reduce<Record<string, number>>((acc, payout) => {
    const key = payout.status;
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  const disputeStatusBreakdown = disputesByStatus.reduce<Record<string, number>>((acc, item) => {
    const key = item.status;
    acc[key] = item._count._all;
    return acc;
  }, {});

  const settlementNetAmount = roundCurrency(
    settlements.reduce((sum, settlement) => sum + toDecimalNumber(settlement.netAmount), 0),
  );
  const payoutAmount = roundCurrency(
    payouts.reduce((sum, payout) => sum + toDecimalNumber(payout.amount), 0),
  );

  const expectedNetFromOrders = roundCurrency(
    completedOrderTotals.total -
      completedOrderTotals.tax -
      completedOrderTotals.fee -
      completedRefundAmount,
  );
  const variance = roundCurrency(expectedNetFromOrders - settlementNetAmount);

  return {
    eventId,
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    orders: {
      completedCount: completedOrderAggregate._count._all,
      subtotalAmount: completedOrderTotals.subtotal,
      taxAmount: completedOrderTotals.tax,
      feeAmount: completedOrderTotals.fee,
      discountAmount: completedOrderTotals.discount,
      totalAmount: completedOrderTotals.total,
    },
    payments: {
      capturedCount: capturedPaymentAggregate._count._all,
      capturedAmount: capturedPaymentAmount,
      failedCount: failedPaymentCount,
    },
    refunds: {
      completedCount: completedRefundAggregate._count._all,
      completedAmount: completedRefundAmount,
    },
    settlements: {
      count: settlements.length,
      netAmount: settlementNetAmount,
      byStatus: settlementStatusBreakdown,
    },
    payouts: {
      count: payouts.length,
      amount: payoutAmount,
      byStatus: payoutStatusBreakdown,
    },
    disputes: {
      count: disputesByStatus.reduce((sum, item) => sum + item._count._all, 0),
      byStatus: disputeStatusBreakdown,
    },
    reconciliation: {
      expectedNetFromOrders,
      settlementNetRecorded: settlementNetAmount,
      variance,
    },
  };
}

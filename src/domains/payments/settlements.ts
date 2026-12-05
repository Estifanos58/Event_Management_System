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
  assertSingleCurrency,
  normalizeCurrencyCode,
} from "@/domains/payments/currency";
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
  CurrencyReconciliationBreakdown,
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

  const completedOrderCurrencies = await prisma.order.groupBy({
    by: ["currency"],
    where: {
      eventId,
      status: OrderStatus.COMPLETED,
      completedAt: {
        gte: periodStart,
        lte: periodEnd,
      },
      ...(parsedInput.currency
        ? {
            currency: parsedInput.currency,
          }
        : {}),
    },
    _count: {
      _all: true,
    },
  });

  let targetCurrency = parsedInput.currency;
  if (!targetCurrency) {
    if (completedOrderCurrencies.length > 1) {
      throw new TicketingDomainError(
        422,
        "UNPROCESSABLE_TICKETING",
        `Event has completed orders across multiple currencies (${completedOrderCurrencies
          .map((row) => normalizeCurrencyCode(row.currency))
          .sort()
          .join(", ")}). Specify currency when creating a settlement.`,
      );
    }

    if (completedOrderCurrencies.length === 1) {
      targetCurrency = normalizeCurrencyCode(
        completedOrderCurrencies[0].currency,
        event.organization.defaultCurrency,
      );
    } else {
      const ticketClassCurrency = await prisma.ticketClass.findFirst({
        where: { eventId },
        orderBy: { price: "desc" },
        select: { currency: true },
      });
      targetCurrency = normalizeCurrencyCode(
        ticketClassCurrency?.currency,
        event.organization.defaultCurrency,
      );
    }
  } else {
    targetCurrency = normalizeCurrencyCode(targetCurrency, event.organization.defaultCurrency);
  }

  const existing = await prisma.settlement.findFirst({
    where: {
      eventId,
      currency: targetCurrency,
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

  const [orderAggregate, refundAggregate] = await Promise.all([
    prisma.order.aggregate({
      where: {
        eventId,
        currency: targetCurrency,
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
        currency: targetCurrency,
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
      currency: targetCurrency,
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
      currency: targetCurrency,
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

  const payoutResult = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${eventId} FOR UPDATE`;

    const settlements = await tx.settlement.findMany({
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

    if (
      parsedInput.settlementIds &&
      settlements.length !== new Set(parsedInput.settlementIds).size
    ) {
      throw new TicketingDomainError(
        409,
        "INVALID_STATE",
        "One or more selected settlements are not READY or already assigned to a payout.",
      );
    }

    const batchCurrency = assertSingleCurrency(
      settlements.map((settlement) => settlement.currency),
      "Payout batch",
      event.organization.defaultCurrency,
    );

    const amount = roundCurrency(
      settlements.reduce((sum, settlement) => sum + toDecimalNumber(settlement.netAmount), 0),
    );

    const createdPayout = await tx.payout.create({
      data: {
        orgId: event.orgId,
        amount,
        currency: batchCurrency,
        status: PayoutStatus.SCHEDULED,
        reference: parsedInput.reference,
      },
    });

    const claimed = await tx.settlement.updateMany({
      where: {
        id: {
          in: settlements.map((settlement) => settlement.id),
        },
        orgId: event.orgId,
        eventId,
        status: SettlementStatus.READY,
        payoutId: null,
      },
      data: {
        payoutId: createdPayout.id,
      },
    });

    if (claimed.count !== settlements.length) {
      throw new TicketingDomainError(
        409,
        "INVALID_STATE",
        "Concurrent payout scheduling modified one or more settlements; retry batch.",
      );
    }

    return {
      payout: createdPayout,
      settlements,
      amount,
    };
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "finance.payout.scheduled",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Payout",
    targetId: payoutResult.payout.id,
    newValue: {
      settlementIds: payoutResult.settlements.map((settlement) => settlement.id),
      settlementCount: payoutResult.settlements.length,
      amount: payoutResult.amount,
      currency: payoutResult.payout.currency,
      reference: payoutResult.payout.reference,
    },
  });

  return {
    payout: payoutResult.payout,
    settlements: payoutResult.settlements,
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

  const currencyFilter = parsedInput.currency
    ? normalizeCurrencyCode(parsedInput.currency, event.organization.defaultCurrency)
    : undefined;

  const periodFilter = {
    gte: periodStart,
    lte: periodEnd,
  };

  const [
    orderGroups,
    capturedPaymentGroups,
    failedPaymentGroups,
    refundGroups,
    settlementGroups,
    payoutGroups,
    disputesByStatus,
  ] = await Promise.all([
    prisma.order.groupBy({
      by: ["currency"],
      where: {
        eventId,
        status: OrderStatus.COMPLETED,
        completedAt: periodFilter,
        ...(currencyFilter ? { currency: currencyFilter } : {}),
      },
      _count: { _all: true },
      _sum: {
        subtotalAmount: true,
        taxAmount: true,
        feeAmount: true,
        discountAmount: true,
        totalAmount: true,
      },
    }),
    prisma.paymentAttempt.groupBy({
      by: ["currency"],
      where: {
        order: { eventId },
        status: {
          in: [PaymentAttemptStatus.CAPTURED, PaymentAttemptStatus.REFUNDED],
        },
        updatedAt: periodFilter,
        ...(currencyFilter ? { currency: currencyFilter } : {}),
      },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.paymentAttempt.groupBy({
      by: ["currency"],
      where: {
        order: { eventId },
        status: PaymentAttemptStatus.FAILED,
        updatedAt: periodFilter,
        ...(currencyFilter ? { currency: currencyFilter } : {}),
      },
      _count: { _all: true },
    }),
    prisma.refund.groupBy({
      by: ["currency"],
      where: {
        order: { eventId },
        status: RefundStatus.COMPLETED,
        completedAt: periodFilter,
        ...(currencyFilter ? { currency: currencyFilter } : {}),
      },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.settlement.groupBy({
      by: ["currency", "status"],
      where: {
        eventId,
        periodStart: { gte: periodStart },
        periodEnd: { lte: periodEnd },
        ...(currencyFilter ? { currency: currencyFilter } : {}),
      },
      _count: { _all: true },
      _sum: { netAmount: true },
    }),
    prisma.payout.groupBy({
      by: ["currency", "status"],
      where: {
        orgId: event.orgId,
        settlements: {
          some: { eventId },
        },
        createdAt: periodFilter,
        ...(currencyFilter ? { currency: currencyFilter } : {}),
      },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.riskCase.groupBy({
      by: ["status"],
      where: {
        eventId,
        source: "PAYMENT_DISPUTE",
        createdAt: periodFilter,
      },
      _count: { _all: true },
    }),
  ]);

  const currencySet = new Set<string>();
  const registerCurrency = (raw: string | null | undefined) => {
    currencySet.add(normalizeCurrencyCode(raw, event.organization.defaultCurrency));
  };

  orderGroups.forEach((row) => registerCurrency(row.currency));
  capturedPaymentGroups.forEach((row) => registerCurrency(row.currency));
  failedPaymentGroups.forEach((row) => registerCurrency(row.currency));
  refundGroups.forEach((row) => registerCurrency(row.currency));
  settlementGroups.forEach((row) => registerCurrency(row.currency));
  payoutGroups.forEach((row) => registerCurrency(row.currency));

  if (currencyFilter) {
    currencySet.add(currencyFilter);
  }

  const currencies = Array.from(currencySet).sort();

  const byCurrency: CurrencyReconciliationBreakdown[] = currencies.map((code) => {
    const orderRow = orderGroups.find(
      (row) => normalizeCurrencyCode(row.currency) === code,
    );
    const capturedRow = capturedPaymentGroups.find(
      (row) => normalizeCurrencyCode(row.currency) === code,
    );
    const failedRow = failedPaymentGroups.find(
      (row) => normalizeCurrencyCode(row.currency) === code,
    );
    const refundRow = refundGroups.find(
      (row) => normalizeCurrencyCode(row.currency) === code,
    );
    const settlementRows = settlementGroups.filter(
      (row) => normalizeCurrencyCode(row.currency) === code,
    );
    const payoutRows = payoutGroups.filter(
      (row) => normalizeCurrencyCode(row.currency) === code,
    );

    const completedOrderTotals = {
      subtotal: roundCurrency(toDecimalNumber(orderRow?._sum.subtotalAmount)),
      tax: roundCurrency(toDecimalNumber(orderRow?._sum.taxAmount)),
      fee: roundCurrency(toDecimalNumber(orderRow?._sum.feeAmount)),
      discount: roundCurrency(toDecimalNumber(orderRow?._sum.discountAmount)),
      total: roundCurrency(toDecimalNumber(orderRow?._sum.totalAmount)),
    };
    const capturedPaymentAmount = roundCurrency(
      toDecimalNumber(capturedRow?._sum.amount),
    );
    const completedRefundAmount = roundCurrency(
      toDecimalNumber(refundRow?._sum.amount),
    );

    const settlementByStatus: Record<string, number> = {};
    let settlementCount = 0;
    let settlementNetAmount = 0;
    for (const row of settlementRows) {
      settlementByStatus[row.status] = (settlementByStatus[row.status] ?? 0) + row._count._all;
      settlementCount += row._count._all;
      settlementNetAmount = roundCurrency(
        settlementNetAmount + toDecimalNumber(row._sum.netAmount),
      );
    }

    const payoutByStatus: Record<string, number> = {};
    let payoutCount = 0;
    let payoutAmount = 0;
    for (const row of payoutRows) {
      payoutByStatus[row.status] = (payoutByStatus[row.status] ?? 0) + row._count._all;
      payoutCount += row._count._all;
      payoutAmount = roundCurrency(payoutAmount + toDecimalNumber(row._sum.amount));
    }

    const expectedNetFromOrders = roundCurrency(
      completedOrderTotals.total -
        completedOrderTotals.tax -
        completedOrderTotals.fee -
        completedRefundAmount,
    );
    const variance = roundCurrency(expectedNetFromOrders - settlementNetAmount);

    return {
      currency: code,
      orders: {
        completedCount: orderRow?._count._all ?? 0,
        subtotalAmount: completedOrderTotals.subtotal,
        taxAmount: completedOrderTotals.tax,
        feeAmount: completedOrderTotals.fee,
        discountAmount: completedOrderTotals.discount,
        totalAmount: completedOrderTotals.total,
      },
      payments: {
        capturedCount: capturedRow?._count._all ?? 0,
        capturedAmount: capturedPaymentAmount,
        failedCount: failedRow?._count._all ?? 0,
      },
      refunds: {
        completedCount: refundRow?._count._all ?? 0,
        completedAmount: completedRefundAmount,
      },
      settlements: {
        count: settlementCount,
        netAmount: settlementNetAmount,
        byStatus: settlementByStatus,
      },
      payouts: {
        count: payoutCount,
        amount: payoutAmount,
        byStatus: payoutByStatus,
      },
      reconciliation: {
        expectedNetFromOrders,
        settlementNetRecorded: settlementNetAmount,
        variance,
      },
    };
  });

  const disputeStatusBreakdown = disputesByStatus.reduce<Record<string, number>>((acc, item) => {
    const key = item.status;
    acc[key] = item._count._all;
    return acc;
  }, {});

  const isMultiCurrency = byCurrency.length > 1;
  const primary = byCurrency[0];
  const singleOrFiltered = !isMultiCurrency && primary ? primary : undefined;

  const totalSettlementStatus = settlementGroups.reduce<Record<string, number>>((acc, row) => {
    acc[row.status] = (acc[row.status] ?? 0) + row._count._all;
    return acc;
  }, {});

  const totalPayoutStatus = payoutGroups.reduce<Record<string, number>>((acc, row) => {
    acc[row.status] = (acc[row.status] ?? 0) + row._count._all;
    return acc;
  }, {});

  return {
    eventId,
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    currency: isMultiCurrency
      ? null
      : (primary?.currency ?? normalizeCurrencyCode(event.organization.defaultCurrency)),
    currencies,
    isMultiCurrency,
    byCurrency,
    orders: singleOrFiltered?.orders ?? {
      completedCount: byCurrency.reduce((sum, b) => sum + b.orders.completedCount, 0),
      subtotalAmount: 0,
      taxAmount: 0,
      feeAmount: 0,
      discountAmount: 0,
      totalAmount: 0,
    },
    payments: singleOrFiltered?.payments ?? {
      capturedCount: byCurrency.reduce((sum, b) => sum + b.payments.capturedCount, 0),
      capturedAmount: 0,
      failedCount: byCurrency.reduce((sum, b) => sum + b.payments.failedCount, 0),
    },
    refunds: singleOrFiltered?.refunds ?? {
      completedCount: byCurrency.reduce((sum, b) => sum + b.refunds.completedCount, 0),
      completedAmount: 0,
    },
    settlements: singleOrFiltered?.settlements ?? {
      count: byCurrency.reduce((sum, b) => sum + b.settlements.count, 0),
      netAmount: 0,
      byStatus: totalSettlementStatus,
    },
    payouts: singleOrFiltered?.payouts ?? {
      count: byCurrency.reduce((sum, b) => sum + b.payouts.count, 0),
      amount: 0,
      byStatus: totalPayoutStatus,
    },
    disputes: {
      count: disputesByStatus.reduce((sum, item) => sum + item._count._all, 0),
      byStatus: disputeStatusBreakdown,
    },
    reconciliation: singleOrFiltered?.reconciliation ?? {
      expectedNetFromOrders: 0,
      settlementNetRecorded: 0,
      variance: 0,
    },
  };
}

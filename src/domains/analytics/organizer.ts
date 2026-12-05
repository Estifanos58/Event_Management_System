import {
  CheckInStatus,
  OrderStatus,
  PaymentAttemptStatus,
  Prisma,
  RefundStatus,
  ReservationStatus,
  TicketStatus,
} from "@prisma/client";
import { prisma } from "@/core/db/prisma";
import { normalizeCurrencyCode, roundMoney } from "@/domains/payments/currency";

function toNumber(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (
    value !== null &&
    typeof value === "object" &&
    "toNumber" in value &&
    typeof (value as { toNumber?: () => number }).toNumber === "function"
  ) {
    return (value as { toNumber: () => number }).toNumber();
  }
  return 0;
}

function buildDayBuckets(start: Date, days: number) {
  const buckets = new Map<
    string,
    { key: string; label: string; date: Date }
  >();
  for (let i = 0; i < days; i += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const key = date.toISOString().slice(0, 10);
    const label = date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    buckets.set(key, { key, label, date });
  }
  return buckets;
}

export type CurrencyAmountSummary = {
  currency: string;
  totalAmount: number;
  count: number;
};

export type OrganizerWorkspaceOverviewAnalytics = {
  trendDays: number;
  primaryCurrency: string;
  isMultiCurrency: boolean;
  revenueByCurrency: CurrencyAmountSummary[];
  dailyTrend: Array<{
    day: string;
    revenue: number;
    orders: number;
    tickets: number;
    checkins: number;
  }>;
  conversion: {
    tickets: number;
    checkins: number;
  };
  topEvents: Array<{
    eventId: string;
    label: string;
    currency: string;
    revenue: number;
    orders: number;
    checkins: number;
  }>;
};

export async function getOrganizerWorkspaceOverviewAnalytics(
  events: Array<{ id: string; title: string }>,
  trendDays = 30,
): Promise<OrganizerWorkspaceOverviewAnalytics> {
  const trendStart = new Date();
  trendStart.setDate(trendStart.getDate() - (trendDays - 1));
  trendStart.setHours(0, 0, 0, 0);

  const buckets = buildDayBuckets(trendStart, trendDays);
  const eventIds = events.map((e) => e.id);

  if (eventIds.length === 0) {
    return {
      trendDays,
      primaryCurrency: "ETB",
      isMultiCurrency: false,
      revenueByCurrency: [],
      dailyTrend: Array.from(buckets.values()).map((b) => ({
        day: b.label,
        revenue: 0,
        orders: 0,
        tickets: 0,
        checkins: 0,
      })),
      conversion: { tickets: 0, checkins: 0 },
      topEvents: [],
    };
  }

  const [
    currencyTotals,
    eventOrderGroups,
    eventCheckInGroups,
    dailyOrderRows,
    dailyTicketRows,
    dailyCheckInRows,
  ] = await Promise.all([
    prisma.order.groupBy({
      by: ["currency"],
      where: {
        eventId: { in: eventIds },
        status: OrderStatus.COMPLETED,
        completedAt: { gte: trendStart },
      },
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["eventId", "currency"],
      where: {
        eventId: { in: eventIds },
        status: OrderStatus.COMPLETED,
        completedAt: { gte: trendStart },
      },
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
    prisma.checkInEvent.groupBy({
      by: ["eventId"],
      where: {
        eventId: { in: eventIds },
        status: CheckInStatus.ACCEPTED,
        scannedAt: { gte: trendStart },
      },
      _count: { _all: true },
    }),
    prisma.$queryRaw<
      Array<{ day: string; currency: string; orders: bigint; revenue: Prisma.Decimal | number }>
    >`
      SELECT
        TO_CHAR(DATE_TRUNC('day', "completedAt"), 'YYYY-MM-DD') AS day,
        UPPER("currency") AS currency,
        COUNT(*)::bigint AS orders,
        COALESCE(SUM("totalAmount"), 0) AS revenue
      FROM "Order"
      WHERE "eventId" = ANY(${eventIds})
        AND "status" = 'COMPLETED'
        AND "completedAt" >= ${trendStart}
      GROUP BY 1, 2
      ORDER BY 1 ASC
    `,
    prisma.$queryRaw<Array<{ day: string; tickets: bigint }>>`
      SELECT
        TO_CHAR(DATE_TRUNC('day', "issuedAt"), 'YYYY-MM-DD') AS day,
        COUNT(*)::bigint AS tickets
      FROM "Ticket"
      WHERE "eventId" = ANY(${eventIds})
        AND "issuedAt" >= ${trendStart}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    prisma.$queryRaw<Array<{ day: string; checkins: bigint }>>`
      SELECT
        TO_CHAR(DATE_TRUNC('day', "scannedAt"), 'YYYY-MM-DD') AS day,
        COUNT(*)::bigint AS checkins
      FROM "CheckInEvent"
      WHERE "eventId" = ANY(${eventIds})
        AND "status" = 'ACCEPTED'
        AND "scannedAt" >= ${trendStart}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
  ]);

  const revenueMap = new Map<string, CurrencyAmountSummary>();
  for (const row of currencyTotals) {
    const code = normalizeCurrencyCode(row.currency);
    const existing = revenueMap.get(code) ?? { currency: code, totalAmount: 0, count: 0 };
    existing.totalAmount = roundMoney(existing.totalAmount + toNumber(row._sum.totalAmount));
    existing.count += row._count._all;
    revenueMap.set(code, existing);
  }

  const revenueByCurrency = Array.from(revenueMap.values()).sort(
    (a, b) => b.count - a.count || b.totalAmount - a.totalAmount,
  );
  const primaryCurrency = revenueByCurrency[0]?.currency ?? "ETB";
  const isMultiCurrency = revenueByCurrency.length > 1;

  const dailyMap = new Map<
    string,
    { day: string; revenue: number; orders: number; tickets: number; checkins: number }
  >();
  for (const [key, bucket] of buckets.entries()) {
    dailyMap.set(key, {
      day: bucket.label,
      revenue: 0,
      orders: 0,
      tickets: 0,
      checkins: 0,
    });
  }

  for (const row of dailyOrderRows) {
    const bucket = dailyMap.get(row.day);
    if (!bucket) continue;
    bucket.orders += Number(row.orders);
    if (normalizeCurrencyCode(row.currency) === primaryCurrency) {
      bucket.revenue = roundMoney(bucket.revenue + toNumber(row.revenue));
    }
  }

  let totalTickets = 0;
  for (const row of dailyTicketRows) {
    const count = Number(row.tickets);
    totalTickets += count;
    const bucket = dailyMap.get(row.day);
    if (bucket) bucket.tickets += count;
  }

  let totalCheckins = 0;
  for (const row of dailyCheckInRows) {
    const count = Number(row.checkins);
    totalCheckins += count;
    const bucket = dailyMap.get(row.day);
    if (bucket) bucket.checkins += count;
  }

  const checkInsByEvent = new Map<string, number>();
  for (const row of eventCheckInGroups) {
    checkInsByEvent.set(row.eventId, row._count._all);
  }

  const titleByEvent = new Map(events.map((e) => [e.id, e.title]));
  const eventPerfMap = new Map<
    string,
    { eventId: string; label: string; currency: string; revenue: number; orders: number; checkins: number }
  >();
  for (const event of events) {
    eventPerfMap.set(event.id, {
      eventId: event.id,
      label: event.title,
      currency: primaryCurrency,
      revenue: 0,
      orders: 0,
      checkins: checkInsByEvent.get(event.id) ?? 0,
    });
  }

  for (const row of eventOrderGroups) {
    const entry = eventPerfMap.get(row.eventId);
    if (!entry) continue;
    entry.orders += row._count._all;
    const rowCurrency = normalizeCurrencyCode(row.currency);
    if (rowCurrency === primaryCurrency || entry.revenue === 0) {
      entry.currency = rowCurrency;
      entry.revenue = roundMoney(entry.revenue + toNumber(row._sum.totalAmount));
    }
  }

  const topEvents = Array.from(eventPerfMap.values())
    .map((entry) => ({
      ...entry,
      label: titleByEvent.get(entry.eventId) ?? entry.label,
    }))
    .sort((a, b) => b.revenue - a.revenue || b.orders - a.orders || b.checkins - a.checkins)
    .slice(0, 8);

  return {
    trendDays,
    primaryCurrency,
    isMultiCurrency,
    revenueByCurrency,
    dailyTrend: Array.from(dailyMap.values()),
    conversion: {
      tickets: totalTickets,
      checkins: totalCheckins,
    },
    topEvents,
  };
}

export type EventAdvancedAnalytics = {
  eventId: string;
  windowDays: number;
  primaryCurrency: string;
  isMultiCurrency: boolean;
  revenueByCurrency: CurrencyAmountSummary[];
  completedOrderCount: number;
  ticketsIssuedCount: number;
  acceptedCheckInCount: number;
  checkInConversionPct: number;
  dailySeries: Array<{
    day: string;
    orders: number;
    tickets: number;
    checkins: number;
    revenue: number;
  }>;
  orderStatusBreakdown: Array<{ label: string; value: number }>;
  attendanceBreakdown: Array<{ label: string; value: number }>;
  tierVelocity: Array<{
    ticketClassId: string;
    name: string;
    type: string;
    currency: string;
    capacity: number;
    issued: number;
    used: number;
    sellThroughPct: number;
    estimatedGross: number;
  }>;
  gateThroughput: Array<{
    gateId: string;
    gateName: string;
    accepted: number;
    duplicate: number;
    rejected: number;
  }>;
  funnel: {
    reservations: number;
    ordersCreated: number;
    ordersCompleted: number;
    ticketsIssued: number;
    checkedIn: number;
  };
};

export async function getEventAdvancedAnalytics(
  eventId: string,
  windowDays = 14,
  fallbackCurrency = "ETB",
): Promise<EventAdvancedAnalytics> {
  const windowStart = new Date();
  windowStart.setDate(windowStart.getDate() - (windowDays - 1));
  windowStart.setHours(0, 0, 0, 0);
  const buckets = buildDayBuckets(windowStart, windowDays);

  const [
    currencyTotals,
    orderStatusRows,
    ticketStatusGroups,
    tierCounts,
    ticketClasses,
    gates,
    gateStatusCounts,
    reservationCount,
    totalOrdersCount,
    dailyOrderRows,
    dailyTicketRows,
    dailyCheckInRows,
  ] = await Promise.all([
    prisma.order.groupBy({
      by: ["currency"],
      where: {
        eventId,
        status: OrderStatus.COMPLETED,
        completedAt: { gte: windowStart },
      },
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["status"],
      where: {
        eventId,
        createdAt: { gte: windowStart },
      },
      _count: { _all: true },
    }),
    prisma.ticket.groupBy({
      by: ["status"],
      where: { eventId },
      _count: { _all: true },
    }),
    prisma.ticket.groupBy({
      by: ["ticketClassId", "status"],
      where: {
        eventId,
        status: { in: [TicketStatus.VALID, TicketStatus.USED] },
      },
      _count: { _all: true },
    }),
    prisma.ticketClass.findMany({
      where: { eventId },
      select: {
        id: true,
        name: true,
        type: true,
        price: true,
        currency: true,
        capacity: true,
      },
      orderBy: { price: "asc" },
    }),
    prisma.gate.findMany({
      where: { eventId },
      select: { id: true, name: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.checkInEvent.groupBy({
      by: ["gateId", "status"],
      where: { eventId },
      _count: { _all: true },
    }),
    prisma.reservation.count({
      where: {
        eventId,
        status: { in: [ReservationStatus.PENDING, ReservationStatus.CONVERTED] },
      },
    }),
    prisma.order.count({ where: { eventId } }),
    prisma.$queryRaw<
      Array<{ day: string; currency: string; orders: bigint; revenue: Prisma.Decimal | number }>
    >`
      SELECT
        TO_CHAR(DATE_TRUNC('day', "completedAt"), 'YYYY-MM-DD') AS day,
        UPPER("currency") AS currency,
        COUNT(*)::bigint AS orders,
        COALESCE(SUM("totalAmount"), 0) AS revenue
      FROM "Order"
      WHERE "eventId" = ${eventId}
        AND "status" = 'COMPLETED'
        AND "completedAt" >= ${windowStart}
      GROUP BY 1, 2
      ORDER BY 1 ASC
    `,
    prisma.$queryRaw<Array<{ day: string; tickets: bigint }>>`
      SELECT
        TO_CHAR(DATE_TRUNC('day', "issuedAt"), 'YYYY-MM-DD') AS day,
        COUNT(*)::bigint AS tickets
      FROM "Ticket"
      WHERE "eventId" = ${eventId}
        AND "issuedAt" >= ${windowStart}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    prisma.$queryRaw<Array<{ day: string; checkins: bigint }>>`
      SELECT
        TO_CHAR(DATE_TRUNC('day', "scannedAt"), 'YYYY-MM-DD') AS day,
        COUNT(*)::bigint AS checkins
      FROM "CheckInEvent"
      WHERE "eventId" = ${eventId}
        AND "status" = 'ACCEPTED'
        AND "scannedAt" >= ${windowStart}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
  ]);

  const revenueMap = new Map<string, CurrencyAmountSummary>();
  let completedOrderCount = 0;
  for (const row of currencyTotals) {
    const code = normalizeCurrencyCode(row.currency);
    completedOrderCount += row._count._all;
    const existing = revenueMap.get(code) ?? { currency: code, totalAmount: 0, count: 0 };
    existing.totalAmount = roundMoney(existing.totalAmount + toNumber(row._sum.totalAmount));
    existing.count += row._count._all;
    revenueMap.set(code, existing);
  }
  const revenueByCurrency = Array.from(revenueMap.values()).sort(
    (a, b) => b.count - a.count || b.totalAmount - a.totalAmount,
  );
  const primaryCurrency =
    revenueByCurrency[0]?.currency ??
    normalizeCurrencyCode(ticketClasses[0]?.currency ?? fallbackCurrency);

  const seriesMap = new Map<
    string,
    { day: string; orders: number; tickets: number; checkins: number; revenue: number }
  >();
  for (const [key, bucket] of buckets.entries()) {
    seriesMap.set(key, {
      day: bucket.label,
      orders: 0,
      tickets: 0,
      checkins: 0,
      revenue: 0,
    });
  }

  for (const row of dailyOrderRows) {
    const bucket = seriesMap.get(row.day);
    if (!bucket) continue;
    bucket.orders += Number(row.orders);
    if (normalizeCurrencyCode(row.currency) === primaryCurrency) {
      bucket.revenue = roundMoney(bucket.revenue + toNumber(row.revenue));
    }
  }

  let windowTickets = 0;
  for (const row of dailyTicketRows) {
    const count = Number(row.tickets);
    windowTickets += count;
    const bucket = seriesMap.get(row.day);
    if (bucket) bucket.tickets += count;
  }

  let windowCheckins = 0;
  for (const row of dailyCheckInRows) {
    const count = Number(row.checkins);
    windowCheckins += count;
    const bucket = seriesMap.get(row.day);
    if (bucket) bucket.checkins += count;
  }

  const allTicketsIssued = ticketStatusGroups
    .filter((r) => r.status === TicketStatus.VALID || r.status === TicketStatus.USED)
    .reduce((acc, r) => acc + r._count._all, 0);
  const allTicketsUsed =
    ticketStatusGroups.find((r) => r.status === TicketStatus.USED)?._count._all ?? 0;

  const tierMap = new Map<string, { issued: number; used: number }>();
  for (const row of tierCounts) {
    const cur = tierMap.get(row.ticketClassId) ?? { issued: 0, used: 0 };
    cur.issued += row._count._all;
    if (row.status === TicketStatus.USED) cur.used += row._count._all;
    tierMap.set(row.ticketClassId, cur);
  }

  const tierVelocity = ticketClasses.map((tc) => {
    const counts = tierMap.get(tc.id) ?? { issued: 0, used: 0 };
    const price = toNumber(tc.price);
    return {
      ticketClassId: tc.id,
      name: tc.name,
      type: tc.type,
      currency: normalizeCurrencyCode(tc.currency),
      capacity: tc.capacity,
      issued: counts.issued,
      used: counts.used,
      sellThroughPct: tc.capacity > 0 ? Math.min(100, Math.round((counts.issued / tc.capacity) * 1000) / 10) : 0,
      estimatedGross: roundMoney(counts.issued * price),
    };
  });

  const gateMap = new Map<
    string,
    { gateId: string; gateName: string; accepted: number; duplicate: number; rejected: number }
  >();
  for (const g of gates) {
    gateMap.set(g.id, { gateId: g.id, gateName: g.name, accepted: 0, duplicate: 0, rejected: 0 });
  }
  for (const row of gateStatusCounts) {
    const g = gateMap.get(row.gateId) ?? {
      gateId: row.gateId,
      gateName: row.gateId.slice(0, 8),
      accepted: 0,
      duplicate: 0,
      rejected: 0,
    };
    if (row.status === CheckInStatus.ACCEPTED) g.accepted += row._count._all;
    if (row.status === CheckInStatus.DUPLICATE) g.duplicate += row._count._all;
    if (row.status === CheckInStatus.REJECTED) g.rejected += row._count._all;
    gateMap.set(row.gateId, g);
  }

  return {
    eventId,
    windowDays,
    primaryCurrency,
    isMultiCurrency: revenueByCurrency.length > 1,
    revenueByCurrency,
    completedOrderCount,
    ticketsIssuedCount: windowTickets,
    acceptedCheckInCount: windowCheckins,
    checkInConversionPct:
      windowTickets > 0 ? Math.round((windowCheckins / windowTickets) * 1000) / 10 : 0,
    dailySeries: Array.from(seriesMap.values()),
    orderStatusBreakdown: orderStatusRows.map((r) => ({
      label: r.status,
      value: r._count._all,
    })),
    attendanceBreakdown: [
      { label: "Checked In", value: allTicketsUsed },
      { label: "Not Checked In", value: Math.max(allTicketsIssued - allTicketsUsed, 0) },
    ],
    tierVelocity,
    gateThroughput: Array.from(gateMap.values()),
    funnel: {
      reservations: reservationCount,
      ordersCreated: totalOrdersCount,
      ordersCompleted: completedOrderCount,
      ticketsIssued: allTicketsIssued,
      checkedIn: allTicketsUsed,
    },
  };
}

export async function getPlatformAdminDashboardAnalytics(trendDays = 30) {
  const trendStart = new Date();
  trendStart.setDate(trendStart.getDate() - (trendDays - 1));
  trendStart.setHours(0, 0, 0, 0);
  const buckets = buildDayBuckets(trendStart, trendDays);

  const [
    usersCount,
    organizationsCount,
    eventsCount,
    activeSessionsCount,
    recentAuditEvents,
    newestUsers,
    eventStatusRows,
    verificationRows,
    auditActionGroups,
    dailyUsers,
    dailyEvents,
    dailySessions,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.organization.count(),
    prisma.event.count(),
    prisma.session.count({ where: { expiresAt: { gt: new Date() } } }),
    prisma.auditEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        action: true,
        scopeType: true,
        scopeId: true,
        targetType: true,
        targetId: true,
        createdAt: true,
        actor: { select: { name: true, email: true } },
      },
    }),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        emailVerified: true,
      },
    }),
    prisma.event.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.user.groupBy({ by: ["emailVerified"], _count: { _all: true } }),
    prisma.auditEvent.groupBy({
      by: ["action"],
      where: { createdAt: { gte: trendStart } },
      _count: { action: true },
      orderBy: { _count: { action: "desc" } },
      take: 6,
    }),
    prisma.$queryRaw<Array<{ day: string; count: bigint }>>`
      SELECT TO_CHAR(DATE_TRUNC('day', "createdAt"), 'YYYY-MM-DD') AS day, COUNT(*)::bigint AS count
      FROM "User" WHERE "createdAt" >= ${trendStart} GROUP BY 1 ORDER BY 1 ASC
    `,
    prisma.$queryRaw<Array<{ day: string; count: bigint }>>`
      SELECT TO_CHAR(DATE_TRUNC('day', "createdAt"), 'YYYY-MM-DD') AS day, COUNT(*)::bigint AS count
      FROM "Event" WHERE "createdAt" >= ${trendStart} GROUP BY 1 ORDER BY 1 ASC
    `,
    prisma.$queryRaw<Array<{ day: string; count: bigint }>>`
      SELECT TO_CHAR(DATE_TRUNC('day', "createdAt"), 'YYYY-MM-DD') AS day, COUNT(*)::bigint AS count
      FROM "Session" WHERE "createdAt" >= ${trendStart} GROUP BY 1 ORDER BY 1 ASC
    `,
  ]);

  const growthSeed = new Map<
    string,
    { day: string; users: number; events: number; sessions: number }
  >();
  for (const [key, b] of buckets.entries()) {
    growthSeed.set(key, { day: b.label, users: 0, events: 0, sessions: 0 });
  }
  for (const row of dailyUsers) {
    const b = growthSeed.get(row.day);
    if (b) b.users = Number(row.count);
  }
  for (const row of dailyEvents) {
    const b = growthSeed.get(row.day);
    if (b) b.events = Number(row.count);
  }
  for (const row of dailySessions) {
    const b = growthSeed.get(row.day);
    if (b) b.sessions = Number(row.count);
  }

  const verifiedUsers = verificationRows.find((r) => r.emailVerified)?._count._all ?? 0;
  const unverifiedUsers = verificationRows.find((r) => !r.emailVerified)?._count._all ?? 0;

  return {
    usersCount,
    organizationsCount,
    eventsCount,
    activeSessionsCount,
    recentAuditEvents,
    newestUsers,
    growthTrend: Array.from(growthSeed.values()),
    eventStatusBreakdown: eventStatusRows.map((row) => ({
      label: row.status,
      value: row._count._all,
    })),
    auditActionBreakdown: auditActionGroups.map((row) => ({
      label: row.action,
      value: row._count.action,
    })),
    emailVerification: {
      verified: verifiedUsers,
      unverified: unverifiedUsers,
    },
  };
}

export type PlatformCurrencySummary = {
  currency: string;
  ordersCount: number;
  completedGross: number;
  platformFees: number;
  processorFees: number;
  refundedCount: number;
  refundedAmount: number;
  payoutsCount: number;
  payoutAmount: number;
};

export async function getPlatformAdminFinanceSummary(selectedCurrency?: string) {
  const [orderGroups, paymentByStatusCurrency, refundGroups, settlementGroups, payoutGroups, disputeCases] =
    await Promise.all([
      prisma.order.groupBy({
        by: ["currency"],
        where: { status: OrderStatus.COMPLETED },
        _count: { _all: true },
        _sum: { totalAmount: true, feeAmount: true, taxAmount: true, discountAmount: true },
      }),
      prisma.paymentAttempt.groupBy({
        by: ["status", "currency"],
        _count: { _all: true },
        _sum: { amount: true },
      }),
      prisma.refund.groupBy({
        by: ["currency"],
        where: { status: RefundStatus.COMPLETED },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      prisma.settlement.groupBy({
        by: ["currency"],
        _count: { _all: true },
        _sum: {
          grossAmount: true,
          netAmount: true,
          platformFeeAmount: true,
          processorFeeAmount: true,
        },
      }),
      prisma.payout.groupBy({
        by: ["currency"],
        _count: { _all: true },
        _sum: { amount: true },
      }),
      prisma.riskCase.groupBy({
        by: ["status"],
        where: { source: "PAYMENT_DISPUTE" },
        _count: { _all: true },
      }),
    ]);

  const byCurrency = new Map<string, PlatformCurrencySummary>();
  const ensure = (rawCode: string): PlatformCurrencySummary => {
    const code = normalizeCurrencyCode(rawCode);
    const existing = byCurrency.get(code);
    if (existing) return existing;
    const created: PlatformCurrencySummary = {
      currency: code,
      ordersCount: 0,
      completedGross: 0,
      platformFees: 0,
      processorFees: 0,
      refundedCount: 0,
      refundedAmount: 0,
      payoutsCount: 0,
      payoutAmount: 0,
    };
    byCurrency.set(code, created);
    return created;
  };

  for (const row of orderGroups) {
    const bucket = ensure(row.currency);
    bucket.ordersCount += row._count._all;
    bucket.completedGross = roundMoney(bucket.completedGross + toNumber(row._sum.totalAmount));
  }
  for (const row of settlementGroups) {
    const bucket = ensure(row.currency);
    bucket.platformFees = roundMoney(bucket.platformFees + toNumber(row._sum.platformFeeAmount));
    bucket.processorFees = roundMoney(bucket.processorFees + toNumber(row._sum.processorFeeAmount));
  }
  for (const row of refundGroups) {
    const bucket = ensure(row.currency);
    bucket.refundedCount += row._count._all;
    bucket.refundedAmount = roundMoney(bucket.refundedAmount + toNumber(row._sum.amount));
  }
  for (const row of payoutGroups) {
    const bucket = ensure(row.currency);
    bucket.payoutsCount += row._count._all;
    bucket.payoutAmount = roundMoney(bucket.payoutAmount + toNumber(row._sum.amount));
  }

  const currencies = Array.from(byCurrency.values()).sort(
    (a, b) => b.ordersCount - a.ordersCount || b.completedGross - a.completedGross,
  );
  const requested = selectedCurrency ? normalizeCurrencyCode(selectedCurrency) : null;
  const activeSummary =
    (requested ? byCurrency.get(requested) : undefined) ??
    currencies[0] ?? {
      currency: "ETB",
      ordersCount: 0,
      completedGross: 0,
      platformFees: 0,
      processorFees: 0,
      refundedCount: 0,
      refundedAmount: 0,
      payoutsCount: 0,
      payoutAmount: 0,
    };

  const paymentStatusRows = paymentByStatusCurrency
    .filter((row) => normalizeCurrencyCode(row.currency) === activeSummary.currency)
    .map((row) => ({
      status: row.status,
      currency: normalizeCurrencyCode(row.currency),
      attempts: row._count._all,
      amount: roundMoney(toNumber(row._sum.amount)),
    }))
    .sort((a, b) => b.attempts - a.attempts);

  const cashflowBreakdown = [
    { label: "Gross Orders", value: activeSummary.completedGross },
    { label: "Platform Fees", value: activeSummary.platformFees },
    { label: "Processor Fees", value: activeSummary.processorFees },
    { label: "Refunded", value: activeSummary.refundedAmount },
    { label: "Payouts", value: activeSummary.payoutAmount },
  ];

  const disputeBreakdown = disputeCases
    .map((risk) => ({ label: risk.status, value: risk._count._all }))
    .sort((a, b) => b.value - a.value);

  return {
    activeCurrency: activeSummary.currency,
    activeSummary,
    currencies,
    paymentStatusRows,
    cashflowBreakdown,
    disputeBreakdown,
  };
}

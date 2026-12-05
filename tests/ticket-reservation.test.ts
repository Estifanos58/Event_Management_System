import assert from "node:assert/strict";
import test from "node:test";
import { EventStatus, Prisma, TicketReleaseStrategy, TicketType } from "@prisma/client";
import { parseDateTimeInTimezone } from "@/core/time/timezone";
import { parseEventTicketClassInput } from "@/domains/events/schemas";
import { evaluateTicketClassAvailability } from "@/domains/ticketing/availability";
import { TicketingDomainError } from "@/domains/ticketing/errors";
import {
  aggregateReservationItems,
  assertInventoryInvariant,
  computeOrderTotals,
  ensureEventOpenForReservations,
  type TicketClassSnapshot,
} from "@/domains/ticketing/inventory";

function makeTicketClass(overrides: Partial<TicketClassSnapshot> = {}): TicketClassSnapshot {
  return {
    id: "tc_free_1",
    name: "FREE Pass",
    hidden: false,
    unlockCode: null,
    salesStartAt: new Date("2026-12-01T00:00:00.000Z"),
    salesEndAt: new Date("2026-12-20T23:59:59.000Z"),
    capacity: 100,
    perOrderLimit: 5,
    type: TicketType.FREE,
    price: new Prisma.Decimal(0),
    currency: "ETB",
    ...overrides,
  };
}

test("ticket reservation availability allows FREE, PAID, and VIP tiers when sales window is open", () => {
  const now = new Date("2026-12-05T12:00:00.000Z");
  const event = {
    status: EventStatus.PUBLISHED,
    ticketSalesPaused: false,
    endAt: new Date("2026-12-21T02:00:00.000Z"),
    remainingTickets: 250,
  };

  const tiers = [
    {
      id: "tc_free",
      name: "FREE Pass",
      capacity: 100,
      perOrderLimit: 5,
      salesStartAt: new Date("2026-11-20T00:00:00.000Z"),
      salesEndAt: new Date("2026-12-20T23:00:00.000Z"),
      soldCount: 12,
      activeHoldCount: 3,
    },
    {
      id: "tc_early",
      name: "Early Bird Pass",
      capacity: 80,
      perOrderLimit: 6,
      salesStartAt: new Date("2026-11-20T00:00:00.000Z"),
      salesEndAt: new Date("2026-12-15T23:00:00.000Z"),
      soldCount: 20,
      activeHoldCount: 0,
    },
    {
      id: "tc_std",
      name: "Standard Pass",
      capacity: 120,
      perOrderLimit: 8,
      salesStartAt: new Date("2026-11-20T00:00:00.000Z"),
      salesEndAt: new Date("2026-12-20T23:00:00.000Z"),
      soldCount: 0,
      activeHoldCount: 0,
    },
    {
      id: "tc_vip",
      name: "VIP Pass",
      capacity: 40,
      perOrderLimit: 4,
      salesStartAt: new Date("2026-11-20T00:00:00.000Z"),
      salesEndAt: new Date("2026-12-20T23:00:00.000Z"),
      soldCount: 5,
      activeHoldCount: 2,
    },
  ];

  for (const tier of tiers) {
    const result = evaluateTicketClassAvailability(event, tier, now);
    assert.equal(result.isAvailable, true, `Expected ${tier.name} to be available`);
    assert.equal(result.status, "AVAILABLE");
    assert.equal(result.reason, null);
    assert.ok(result.remaining > 0);
    assert.ok(result.maxOrderQuantity >= 1);
  }
});

test("ticket sales window boundaries and timezone conversions are evaluated accurately", () => {
  // 2026-12-05 18:00 in Africa/Addis_Ababa (UTC+3) === 2026-12-05T15:00:00.000Z
  const salesStart = parseDateTimeInTimezone("2026-12-05T18:00", "Africa/Addis_Ababa");
  // 2026-12-05 21:00 in Africa/Addis_Ababa (UTC+3) === 2026-12-05T18:00:00.000Z
  const salesEnd = parseDateTimeInTimezone("2026-12-05T21:00", "Africa/Addis_Ababa");
  const eventEnd = parseDateTimeInTimezone("2026-12-05T23:00", "Africa/Addis_Ababa");

  const event = {
    status: EventStatus.PUBLISHED,
    ticketSalesPaused: false,
    endAt: eventEnd,
  };
  const tier = {
    id: "tc_tz",
    name: "FREE Pass",
    capacity: 50,
    perOrderLimit: 4,
    salesStartAt: salesStart,
    salesEndAt: salesEnd,
    soldCount: 0,
    activeHoldCount: 0,
  };

  // 1ms before salesStart
  const beforeStart = evaluateTicketClassAvailability(
    event,
    tier,
    new Date(salesStart.getTime() - 1),
  );
  assert.equal(beforeStart.isAvailable, false);
  assert.equal(beforeStart.status, "NOT_STARTED");
  assert.equal(beforeStart.reason, "Sales have not started for ticket class FREE Pass.");

  // Exact salesStart (inclusive)
  const atStart = evaluateTicketClassAvailability(event, tier, salesStart);
  assert.equal(atStart.isAvailable, true);
  assert.equal(atStart.status, "AVAILABLE");

  // Exact salesEnd (inclusive)
  const atEnd = evaluateTicketClassAvailability(event, tier, salesEnd);
  assert.equal(atEnd.isAvailable, true);
  assert.equal(atEnd.status, "AVAILABLE");

  // 1ms after salesEnd
  const afterEnd = evaluateTicketClassAvailability(
    event,
    tier,
    new Date(salesEnd.getTime() + 1),
  );
  assert.equal(afterEnd.isAvailable, false);
  assert.equal(afterEnd.status, "ENDED");
  assert.equal(afterEnd.reason, "Sales have ended for ticket class FREE Pass.");
});

test("unpublished, paused, concluded, and sold-out events/tiers are rejected with accurate messages", () => {
  const now = new Date("2026-12-05T12:00:00.000Z");
  const baseTier = {
    id: "tc_1",
    name: "Standard Pass",
    capacity: 50,
    perOrderLimit: 4,
    salesStartAt: new Date("2026-12-01T00:00:00.000Z"),
    salesEndAt: new Date("2026-12-20T00:00:00.000Z"),
    soldCount: 0,
    activeHoldCount: 0,
  };

  // Unpublished (DRAFT)
  const draftEval = evaluateTicketClassAvailability(
    { status: EventStatus.DRAFT, ticketSalesPaused: false, endAt: new Date("2026-12-21T00:00:00.000Z") },
    baseTier,
    now,
  );
  assert.equal(draftEval.isAvailable, false);
  assert.equal(draftEval.status, "UNAVAILABLE");
  assert.match(draftEval.reason ?? "", /PUBLISHED or LIVE/i);

  assert.throws(
    () =>
      ensureEventOpenForReservations(
        { status: EventStatus.DRAFT, ticketSalesPaused: false, endAt: new Date("2026-12-21T00:00:00.000Z") },
        now,
      ),
    (err: unknown) => err instanceof TicketingDomainError && err.status === 409,
  );

  // Paused
  const pausedEval = evaluateTicketClassAvailability(
    { status: EventStatus.PUBLISHED, ticketSalesPaused: true, endAt: new Date("2026-12-21T00:00:00.000Z") },
    baseTier,
    now,
  );
  assert.equal(pausedEval.isAvailable, false);
  assert.equal(pausedEval.status, "PAUSED");
  assert.match(pausedEval.reason ?? "", /paused/i);

  // Concluded event
  const concludedEval = evaluateTicketClassAvailability(
    { status: EventStatus.PUBLISHED, ticketSalesPaused: false, endAt: new Date("2026-12-05T11:59:59.000Z") },
    baseTier,
    now,
  );
  assert.equal(concludedEval.isAvailable, false);
  assert.equal(concludedEval.status, "EVENT_ENDED");
  assert.match(concludedEval.reason ?? "", /already concluded/i);

  // Sold out tier
  const soldOutEval = evaluateTicketClassAvailability(
    { status: EventStatus.LIVE, ticketSalesPaused: false, endAt: new Date("2026-12-21T00:00:00.000Z") },
    { ...baseTier, soldCount: 45, activeHoldCount: 5 },
    now,
  );
  assert.equal(soldOutEval.isAvailable, false);
  assert.equal(soldOutEval.status, "SOLD_OUT");
  assert.equal(soldOutEval.remaining, 0);
  assert.equal(soldOutEval.reason, "Ticket class Standard Pass is sold out.");
});

test("free and paid order totals calculate accurately without charging fees on free reservations", () => {
  const freeTier = makeTicketClass({ id: "tc_free", type: TicketType.FREE, price: new Prisma.Decimal(0) });
  const paidTier = makeTicketClass({ id: "tc_paid", name: "Standard Pass", type: TicketType.PAID, price: new Prisma.Decimal(250) });
  const vipTier = makeTicketClass({ id: "tc_vip", name: "VIP Pass", type: TicketType.VIP, price: new Prisma.Decimal(1000) });

  const map = new Map<string, TicketClassSnapshot>([
    [freeTier.id, freeTier],
    [paidTier.id, paidTier],
    [vipTier.id, vipTier],
  ]);

  const freeTotals = computeOrderTotals(map, [{ ticketClassId: freeTier.id, quantity: 3 }]);
  assert.equal(freeTotals.subtotal, 0);
  assert.equal(freeTotals.fee, 0);
  assert.equal(freeTotals.discount, 0);
  assert.equal(freeTotals.total, 0);

  const paidTotals = computeOrderTotals(map, [{ ticketClassId: paidTier.id, quantity: 2 }]);
  assert.equal(paidTotals.subtotal, 500);
  assert.equal(paidTotals.fee, 15);
  assert.equal(paidTotals.total, 515);

  const vipPromoTotals = computeOrderTotals(
    map,
    [{ ticketClassId: vipTier.id, quantity: 1 }],
    "EARLY10",
  );
  assert.equal(vipPromoTotals.subtotal, 1000);
  assert.equal(vipPromoTotals.discount, 100);
  assert.equal(vipPromoTotals.fee, 30);
  assert.equal(vipPromoTotals.total, 930);
});

test("ticket class schema supports advance sales before event start and enforces pricing rules", () => {
  const parsed = parseEventTicketClassInput({
    name: "Early Bird FREE",
    type: TicketType.FREE,
    price: 0,
    currency: "etb",
    salesStartAt: "2026-12-01T09:00:00.000Z",
    salesEndAt: "2026-12-20T18:00:00.000Z",
    capacity: 150,
    perOrderLimit: 5,
    releaseStrategy: TicketReleaseStrategy.EARLY_BIRD,
  });

  assert.equal(parsed.currency, "ETB");
  assert.equal(parsed.price, 0);
  assert.equal(parsed.type, TicketType.FREE);

  assert.throws(
    () =>
      parseEventTicketClassInput({
        name: "Invalid Free",
        type: TicketType.FREE,
        price: 100,
        currency: "ETB",
        salesStartAt: "2026-12-01T09:00:00.000Z",
        salesEndAt: "2026-12-20T18:00:00.000Z",
        capacity: 100,
        perOrderLimit: 5,
        releaseStrategy: TicketReleaseStrategy.STANDARD,
      }),
    /FREE ticket classes must have a price of 0/i,
  );
});

test("concurrent reservation attempts never oversell remaining inventory", async () => {
  const capacity = 5;
  const sold = 2;
  let activeHolds = 1; // 2 remaining

  let lockChain = Promise.resolve();
  async function serializedReserve(quantity: number): Promise<boolean> {
    const run = lockChain.then(() => {
      assertInventoryInvariant({ capacity, sold, activeHolds, blocked: 0 });
      const available = capacity - sold - activeHolds;
      if (available < quantity) {
        throw new TicketingDomainError(409, "INVENTORY_UNAVAILABLE", "Insufficient inventory.");
      }
      activeHolds += quantity;
      return true;
    });
    lockChain = run.catch(() => false).then(() => undefined);
    return run;
  }

  const attempts = await Promise.allSettled([
    serializedReserve(2),
    serializedReserve(1),
    serializedReserve(1),
  ]);

  const succeeded = attempts.filter((res) => res.status === "fulfilled").length;
  const rejected = attempts.filter((res) => res.status === "rejected").length;

  assert.equal(succeeded, 1);
  assert.equal(rejected, 2);
  assert.equal(sold + activeHolds, capacity);

  const merged = aggregateReservationItems([
    { ticketClassId: "tc_1", quantity: 1 },
    { ticketClassId: "tc_1", quantity: 2 },
  ]);
  assert.deepEqual(merged, [{ ticketClassId: "tc_1", quantity: 3, accessCode: undefined }]);
});

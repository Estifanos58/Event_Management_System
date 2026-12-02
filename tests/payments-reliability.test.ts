import assert from "node:assert/strict";
import test from "node:test";
import {
  EventStatus,
  OrderStatus,
  PaymentAttemptStatus,
  Prisma,
  ReservationStatus,
} from "@prisma/client";
import { computeRefundPolicyDecision } from "@/domains/payments/refunds";
import {
  aggregateReservationItems,
  assertInventoryInvariant,
  assertUniqueConstraintError,
} from "@/domains/ticketing/inventory";
import {
  canDowngradeOrderFromFailureCallback,
  isPaymentVerificationStale,
} from "@/domains/ticketing/payments";
import { TicketingDomainError } from "@/domains/ticketing/errors";

test("canDowngradeOrderFromFailureCallback protects COMPLETED and CANCELLED orders", () => {
  assert.equal(
    canDowngradeOrderFromFailureCallback({
      orderStatus: OrderStatus.COMPLETED,
      attemptStatus: PaymentAttemptStatus.PROCESSING,
      hasOtherCapturedAttempt: false,
    }),
    false,
  );

  assert.equal(
    canDowngradeOrderFromFailureCallback({
      orderStatus: OrderStatus.CANCELLED,
      attemptStatus: PaymentAttemptStatus.INITIATED,
      hasOtherCapturedAttempt: false,
    }),
    false,
  );
});

test("canDowngradeOrderFromFailureCallback blocks terminal attempts and orders with captured siblings", () => {
  for (const terminalStatus of [
    PaymentAttemptStatus.CAPTURED,
    PaymentAttemptStatus.FAILED,
    PaymentAttemptStatus.VOIDED,
    PaymentAttemptStatus.REFUNDED,
  ]) {
    assert.equal(
      canDowngradeOrderFromFailureCallback({
        orderStatus: OrderStatus.PENDING,
        attemptStatus: terminalStatus,
        hasOtherCapturedAttempt: false,
      }),
      false,
    );
  }

  assert.equal(
    canDowngradeOrderFromFailureCallback({
      orderStatus: OrderStatus.PENDING,
      attemptStatus: PaymentAttemptStatus.INITIATED,
      hasOtherCapturedAttempt: true,
    }),
    false,
  );

  assert.equal(
    canDowngradeOrderFromFailureCallback({
      orderStatus: OrderStatus.PENDING,
      attemptStatus: PaymentAttemptStatus.PROCESSING,
      hasOtherCapturedAttempt: false,
    }),
    true,
  );
});

test("isPaymentVerificationStale detects expired reservations past grace window and 24h+ attempts", () => {
  const baseNow = new Date("2026-06-01T12:00:00.000Z").getTime();

  assert.equal(
    isPaymentVerificationStale({
      reservationStatus: ReservationStatus.PENDING,
      reservationExpiresAt: new Date(baseNow - 6 * 60 * 1000),
      attemptCreatedAt: new Date(baseNow - 10 * 60 * 1000),
      nowMs: baseNow,
    }),
    true,
  );

  assert.equal(
    isPaymentVerificationStale({
      reservationStatus: ReservationStatus.PENDING,
      reservationExpiresAt: new Date(baseNow + 5 * 60 * 1000),
      attemptCreatedAt: new Date(baseNow - 24 * 60 * 60 * 1000),
      nowMs: baseNow,
    }),
    true,
  );

  assert.equal(
    isPaymentVerificationStale({
      reservationStatus: ReservationStatus.PENDING,
      reservationExpiresAt: new Date(baseNow - 2 * 60 * 1000),
      attemptCreatedAt: new Date(baseNow - 3 * 60 * 1000),
      nowMs: baseNow,
    }),
    false,
  );
});

test("computeRefundPolicyDecision prevents concurrent refunds from exceeding committed balance", () => {
  const nowDate = new Date("2026-06-01T12:00:00.000Z");
  const eventStartAt = new Date("2026-06-10T12:00:00.000Z");

  // Order total is 1000, 300 completed + 500 already REQUESTED/PROCESSING in flight = 800 committed.
  const decision = computeRefundPolicyDecision({
    orderId: "ord_1",
    currency: "ETB",
    orderTotalAmount: 1000,
    refundedAmount: 300,
    committedAmount: 800,
    eventStatus: EventStatus.PUBLISHED,
    eventStartAt,
    totalSessions: 2,
    cancelledSessions: 0,
    nowDate,
  });

  assert.equal(decision.policyWindow, "FULL");
  assert.equal(decision.policyPercent, 100);
  assert.equal(decision.refundableRemaining, 700);
  assert.equal(decision.committedRemaining, 200);
  assert.equal(decision.policyCommittedRemaining, 200);
});

test("computeRefundPolicyDecision enforces partial windows and session cancellations", () => {
  const nowDate = new Date("2026-06-01T12:00:00.000Z");

  // 36 hours before start => 50% partial window.
  const partialDecision = computeRefundPolicyDecision({
    orderId: "ord_2",
    currency: "ETB",
    orderTotalAmount: 400,
    refundedAmount: 0,
    committedAmount: 150,
    eventStatus: EventStatus.PUBLISHED,
    eventStartAt: new Date(nowDate.getTime() + 36 * 60 * 60 * 1000),
    totalSessions: 4,
    cancelledSessions: 0,
    nowDate,
  });

  assert.equal(partialDecision.policyWindow, "PARTIAL");
  assert.equal(partialDecision.policyPercent, 50);
  assert.equal(partialDecision.maxRefundAmount, 200);
  assert.equal(partialDecision.policyCommittedRemaining, 50);

  // 10 hours before start, but 3 of 4 sessions cancelled => 75%.
  const sessionCancelDecision = computeRefundPolicyDecision({
    orderId: "ord_3",
    currency: "ETB",
    orderTotalAmount: 400,
    refundedAmount: 0,
    committedAmount: 0,
    eventStatus: EventStatus.PUBLISHED,
    eventStartAt: new Date(nowDate.getTime() + 10 * 60 * 60 * 1000),
    totalSessions: 4,
    cancelledSessions: 3,
    nowDate,
  });

  assert.equal(sessionCancelDecision.policyWindow, "PARTIAL");
  assert.equal(sessionCancelDecision.policyPercent, 75);
  assert.equal(sessionCancelDecision.maxRefundAmount, 300);
});

test("assertInventoryInvariant and aggregateReservationItems enforce capacity and merge items", () => {
  assert.doesNotThrow(() => {
    assertInventoryInvariant({
      capacity: 100,
      sold: 60,
      activeHolds: 30,
      blocked: 10,
    });
  });

  assert.throws(
    () => {
      assertInventoryInvariant({
        capacity: 100,
        sold: 61,
        activeHolds: 30,
        blocked: 10,
      });
    },
    (error: unknown) =>
      error instanceof TicketingDomainError && error.code === "INVENTORY_UNAVAILABLE",
  );

  const aggregated = aggregateReservationItems([
    { ticketClassId: "tc_vip", quantity: 2, accessCode: "VIP2026" },
    { ticketClassId: "tc_ga", quantity: 1 },
    { ticketClassId: "tc_vip", quantity: 3 },
  ]);

  assert.deepEqual(aggregated, [
    { ticketClassId: "tc_vip", quantity: 5, accessCode: "VIP2026" },
    { ticketClassId: "tc_ga", quantity: 1, accessCode: undefined },
  ]);
});

test("assertUniqueConstraintError recognizes partial unique index P2002 conflicts", () => {
  const err = new Prisma.PrismaClientKnownRequestError(
    'Unique constraint failed on the index "PaymentAttempt_one_active_per_order_idx"',
    {
      code: "P2002",
      clientVersion: "6.19.3",
      meta: { target: ["PaymentAttempt_one_active_per_order_idx"] },
    },
  );

  assert.equal(
    assertUniqueConstraintError(err, "PaymentAttempt_one_active_per_order_idx"),
    true,
  );
  assert.equal(assertUniqueConstraintError(err, "idempotencyKey"), false);
});

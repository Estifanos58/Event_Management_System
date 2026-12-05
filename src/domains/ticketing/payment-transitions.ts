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
import { prisma } from "@/core/db/prisma";
import { env } from "@/core/env";
import { enqueueOrderConfirmationNotification, enqueueSystemNotification } from "@/domains/notifications/service";
import { TicketingDomainError } from "@/domains/ticketing/errors";
import {
  assertInventoryInvariant,
  generateTicketQrToken,
  getEventInventoryState,
  getTicketClassInventoryState,
  lockEventRow,
  lockOrderRow,
  lockTicketClassRows,
} from "@/domains/ticketing/inventory";
import {
  isTerminalPaymentAttemptStatus,
  now,
} from "@/domains/ticketing/schemas";

const EXPIRED_PAYMENT_GRACE_MS = 5 * 60 * 1000;
export const STALE_PENDING_PAYMENT_AGE_MS = 24 * 60 * 60 * 1000;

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
          where: { id: { in: requestedUserIds } },
          select: { id: true },
        })
      : Promise.resolve([]),
    requestedEmails.length
      ? tx.user.findMany({
          where: { email: { in: requestedEmails } },
          select: { id: true, email: true },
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
          event: { select: { title: true } },
        },
      }),
      tx.paymentAttempt.findUnique({
        where: { id: attemptId },
        select: { id: true, status: true },
      }),
      tx.paymentAttempt.findFirst({
        where: {
          orderId,
          id: { not: attemptId },
          status: {
            in: [PaymentAttemptStatus.CAPTURED, PaymentAttemptStatus.REFUNDED],
          },
        },
        select: { id: true },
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
      where: { id: attemptId },
      data: {
        status: PaymentAttemptStatus.FAILED,
        failureCode,
        providerEventId,
        callbackPayload,
      },
    });

    await tx.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.FAILED },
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
      where: { id: attemptId },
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
        where: { id: orderId },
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
            where: { id: paymentAttemptId },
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
            where: { id: ticket.id },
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
        where: { id: order.id },
        data: {
          status: OrderStatus.COMPLETED,
          completedAt: now(),
        },
      });

      await tx.reservation.update({
        where: { id: order.reservationId },
        data: { status: ReservationStatus.CONFIRMED },
      });

      await tx.paymentAttempt.update({
        where: { id: paymentAttemptId },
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

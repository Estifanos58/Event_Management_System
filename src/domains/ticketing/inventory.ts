import {
  EventStatus,
  Prisma,
  Role,
  ReservationStatus,
  ScopeType,
  TicketStatus,
} from "@prisma/client";
import { getServerSessionOrNull } from "@/core/auth/session";
import { prisma } from "@/core/db/prisma";
import { env } from "@/core/env";
import { TICKET_QR_PREFIX } from "@/domains/checkin/qr-payload";
import { createSignedTicketQrToken } from "@/domains/checkin/qr-signing";
import {
  AuthorizationError,
  createAccessContext,
  requirePermission,
} from "@/domains/identity/guards";
import { ROLE_DEFAULT_PERMISSIONS } from "@/domains/identity/types";
import { TicketingDomainError } from "@/domains/ticketing/errors";
import { now, toCurrencyAmount } from "@/domains/ticketing/schemas";
import type { CreateReservationInput } from "@/domains/ticketing/types";

export type TicketClassSnapshot = {
  id: string;
  name: string;
  hidden: boolean;
  unlockCode: string | null;
  salesStartAt: Date;
  salesEndAt: Date;
  capacity: number;
  perOrderLimit: number;
  type: "FREE" | "PAID" | "VIP";
  price: Prisma.Decimal;
  currency: string;
};

export function aggregateReservationItems(items: CreateReservationInput["items"]) {
  const map = new Map<
    string,
    {
      quantity: number;
      accessCode?: string;
    }
  >();

  for (const item of items) {
    const existing = map.get(item.ticketClassId);

    if (existing) {
      existing.quantity += item.quantity;

      if (!existing.accessCode && item.accessCode) {
        existing.accessCode = item.accessCode;
      }

      continue;
    }

    map.set(item.ticketClassId, {
      quantity: item.quantity,
      accessCode: item.accessCode,
    });
  }

  return Array.from(map.entries()).map(([ticketClassId, value]) => ({
    ticketClassId,
    quantity: value.quantity,
    accessCode: value.accessCode,
  }));
}

export async function lockEventRow(tx: Prisma.TransactionClient, eventId: string) {
  await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${eventId} FOR UPDATE`;
}

export async function lockOrderRow(tx: Prisma.TransactionClient, orderId: string) {
  await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
}

export async function lockTicketClassRows(
  tx: Prisma.TransactionClient,
  ticketClassIds: string[],
) {
  const uniqueSortedIds = Array.from(new Set(ticketClassIds)).sort();

  for (const ticketClassId of uniqueSortedIds) {
    await tx.$queryRaw`SELECT id FROM "TicketClass" WHERE id = ${ticketClassId} FOR UPDATE`;
  }
}

export async function getEventInventoryState(
  tx: Prisma.TransactionClient,
  eventId: string,
  totalCapacity: number | null,
) {
  if (totalCapacity === null) {
    return null;
  }

  const [soldCount, activeHoldCount] = await Promise.all([
    tx.ticket.aggregate({
      where: {
        eventId,
        status: {
          in: [TicketStatus.VALID, TicketStatus.USED],
        },
      },
      _count: {
        _all: true,
      },
    }),
    tx.reservationItem.aggregate({
      where: {
        reservation: {
          eventId,
          status: ReservationStatus.PENDING,
          expiresAt: {
            gt: now(),
          },
        },
      },
      _sum: {
        quantity: true,
      },
    }),
  ]);

  const sold = soldCount._count._all;
  const activeHolds = activeHoldCount._sum.quantity ?? 0;
  const blocked = 0;

  return {
    capacity: totalCapacity,
    sold,
    activeHolds,
    blocked,
    available: totalCapacity - sold - activeHolds - blocked,
  };
}

export function assertUniqueConstraintError(
  error: unknown,
  fieldName: string,
): error is Prisma.PrismaClientKnownRequestError {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }

  if (error.code !== "P2002") {
    return false;
  }

  const target = error.meta?.target;

  if (Array.isArray(target)) {
    return target.some((entry) => String(entry).includes(fieldName));
  }

  const constraintMessage = error.message ?? "";
  return String(target ?? "").includes(fieldName) || constraintMessage.includes(fieldName);
}

export async function requireTicketingPermission(
  eventId: string,
  permission: "ticket.manage" | "event.read",
  action: string,
) {
  const context = createAccessContext(ScopeType.EVENT, eventId);
  return requirePermission({
    context,
    permission,
    action,
    targetType: "Event",
    targetId: eventId,
  });
}

export async function requireTicketingSelfServicePermission(eventId: string, action: string) {
  try {
    return await requireTicketingPermission(eventId, "event.read", action);
  } catch (error) {
    if (!(error instanceof AuthorizationError) || error.status !== 403) {
      throw error;
    }

    const session = await getServerSessionOrNull();

    if (!session) {
      throw new AuthorizationError(401, "Authentication is required.");
    }

    await prisma.roleBinding.upsert({
      where: {
        userId_role_scopeType_scopeId: {
          userId: session.user.id,
          role: Role.ATTENDEE,
          scopeType: ScopeType.PERSONAL,
          scopeId: session.user.id,
        },
      },
      update: {
        permissions: ROLE_DEFAULT_PERMISSIONS[Role.ATTENDEE],
      },
      create: {
        userId: session.user.id,
        role: Role.ATTENDEE,
        scopeType: ScopeType.PERSONAL,
        scopeId: session.user.id,
        permissions: ROLE_DEFAULT_PERMISSIONS[Role.ATTENDEE],
      },
    });

    return requirePermission({
      context: createAccessContext(ScopeType.PERSONAL, session.user.id),
      permission: "profile.manage",
      action: `${action}.self_service`,
      targetType: "Event",
      targetId: eventId,
    });
  }
}

export async function loadEventForTicketing(eventId: string) {
  const event = await prisma.event.findUnique({
    where: {
      id: eventId,
    },
    select: {
      id: true,
      orgId: true,
      title: true,
      status: true,
      startAt: true,
      endAt: true,
      totalCapacity: true,
      ticketSalesPaused: true,
      organization: {
        select: {
          defaultCurrency: true,
        },
      },
    },
  });

  if (!event) {
    throw new TicketingDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  return event;
}

export function ensureEventOpenForReservations(
  event: {
    status: EventStatus;
    ticketSalesPaused: boolean;
    endAt?: Date;
  },
  currentTime: Date = now(),
) {
  const allowedStatuses = new Set<EventStatus>([EventStatus.PUBLISHED, EventStatus.LIVE]);

  if (!allowedStatuses.has(event.status)) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "Reservations are allowed only when event status is PUBLISHED or LIVE.",
    );
  }

  if (event.ticketSalesPaused) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "Ticket sales are currently paused for this event.",
    );
  }

  if (event.endAt && currentTime.getTime() > event.endAt.getTime()) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "Sales have ended because this event has already concluded.",
    );
  }
}

export async function loadTicketClassesForReservation(
  eventId: string,
  ticketClassIds: string[],
  dbClient: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const uniqueTicketClassIds = Array.from(new Set(ticketClassIds));

  const ticketClasses = await dbClient.ticketClass.findMany({
    where: {
      eventId,
      id: {
        in: uniqueTicketClassIds,
      },
    },
    select: {
      id: true,
      name: true,
      hidden: true,
      unlockCode: true,
      salesStartAt: true,
      salesEndAt: true,
      capacity: true,
      perOrderLimit: true,
      type: true,
      price: true,
      currency: true,
    },
  });

  if (ticketClasses.length !== uniqueTicketClassIds.length) {
    throw new TicketingDomainError(
      404,
      "TICKET_CLASS_NOT_FOUND",
      "One or more ticket classes were not found in this event.",
    );
  }

  const map = new Map<string, TicketClassSnapshot>();
  for (const ticketClass of ticketClasses) {
    map.set(ticketClass.id, ticketClass);
  }

  return map;
}

export async function getTicketClassInventoryState(
  tx: Prisma.TransactionClient,
  ticketClassId: string,
) {
  const [ticketClass, soldCount, activeHoldCount] = await Promise.all([
    tx.ticketClass.findUnique({
      where: {
        id: ticketClassId,
      },
      select: {
        capacity: true,
      },
    }),
    tx.ticket.aggregate({
      where: {
        ticketClassId,
        status: {
          in: [TicketStatus.VALID, TicketStatus.USED],
        },
      },
      _count: {
        _all: true,
      },
    }),
    tx.reservationItem.aggregate({
      where: {
        ticketClassId,
        reservation: {
          status: ReservationStatus.PENDING,
          expiresAt: {
            gt: now(),
          },
        },
      },
      _sum: {
        quantity: true,
      },
    }),
  ]);

  if (!ticketClass) {
    throw new TicketingDomainError(
      404,
      "TICKET_CLASS_NOT_FOUND",
      "Ticket class not found.",
    );
  }

  const sold = soldCount._count._all;
  const activeHolds = activeHoldCount._sum.quantity ?? 0;
  const blocked = 0;

  return {
    capacity: ticketClass.capacity,
    sold,
    activeHolds,
    blocked,
    available: ticketClass.capacity - sold - activeHolds - blocked,
  };
}

export function assertInventoryInvariant(state: {
  capacity: number;
  sold: number;
  activeHolds: number;
  blocked: number;
}) {
  if (state.sold + state.activeHolds + state.blocked > state.capacity) {
    throw new TicketingDomainError(
      409,
      "INVENTORY_UNAVAILABLE",
      "Inventory invariant violated: sold + activeHolds + blocked must not exceed capacity.",
    );
  }
}

export async function expireReservationsTx(
  tx: Prisma.TransactionClient,
  eventId?: string,
): Promise<number> {
  const result = await tx.reservation.updateMany({
    where: {
      status: ReservationStatus.PENDING,
      expiresAt: {
        lte: now(),
      },
      ...(eventId
        ? {
            eventId,
          }
        : {}),
    },
    data: {
      status: ReservationStatus.EXPIRED,
    },
  });

  return result.count;
}

export function computeOrderTotals(
  ticketClasses: Map<string, TicketClassSnapshot>,
  items: Array<{ ticketClassId: string; quantity: number }>,
  promoCode?: string,
) {
  let subtotal = 0;

  for (const item of items) {
    const ticketClass = ticketClasses.get(item.ticketClassId);

    if (!ticketClass) {
      throw new TicketingDomainError(
        404,
        "TICKET_CLASS_NOT_FOUND",
        "Ticket class not found for order pricing.",
      );
    }

    subtotal += toCurrencyAmount(ticketClass.price) * item.quantity;
  }

  const discount = promoCode ? Math.min(subtotal * 0.1, subtotal) : 0;
  const tax = 0;
  const fee = subtotal > 0 ? Math.round(subtotal * 0.03 * 100) / 100 : 0;
  const total = Math.max(0, subtotal - discount + tax + fee);

  return {
    subtotal,
    discount,
    tax,
    fee,
    total,
  };
}

export function generateInvoiceReference(orderId: string) {
  return `INV-${orderId.slice(-8).toUpperCase()}`;
}

export function generateTicketQrToken(input: {
  ticketId: string;
  buyerId: string;
  eventId: string;
  boughtAt: Date;
}) {
  return createSignedTicketQrToken(
    {
      version: 1,
      ticketId: input.ticketId,
      buyerId: input.buyerId,
      eventId: input.eventId,
      boughtAt: input.boughtAt.toISOString(),
    },
    env.CHECKIN_QR_SECRET ?? env.BETTER_AUTH_SECRET,
  );
}

export async function rotateLegacyTicketQrTokens(eventId?: string) {
  const batchSize = 200;
  let rotated = 0;

  while (true) {
    const legacyTickets = await prisma.ticket.findMany({
      where: {
        ...(eventId
          ? {
              eventId,
            }
          : {}),
        qrToken: {
          not: {
            startsWith: `${TICKET_QR_PREFIX}.`,
          },
        },
      },
      select: {
        id: true,
        eventId: true,
        issuedAt: true,
        order: {
          select: {
            buyerUserId: true,
          },
        },
      },
      orderBy: {
        issuedAt: "asc",
      },
      take: batchSize,
    });

    if (legacyTickets.length === 0) {
      break;
    }

    const updateOperations = legacyTickets.map((ticket) =>
      prisma.ticket.update({
        where: {
          id: ticket.id,
        },
        data: {
          qrToken: generateTicketQrToken({
            ticketId: ticket.id,
            buyerId: ticket.order.buyerUserId,
            eventId: ticket.eventId,
            boughtAt: ticket.issuedAt,
          }),
        },
      }),
    );

    await prisma.$transaction(updateOperations);

    rotated += updateOperations.length;

    if (legacyTickets.length < batchSize) {
      break;
    }
  }

  return rotated;
}

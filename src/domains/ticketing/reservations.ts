import {
  NotificationType,
  OrderStatus,
  Prisma,
  ReservationStatus,
  ScopeType,
  WaitlistStatus,
} from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { prisma } from "@/core/db/prisma";
import { env } from "@/core/env";
import { findBlockingUserBanForOrganization } from "@/domains/moderation/service";
import { enqueueSystemNotification } from "@/domains/notifications/service";
import { evaluateTicketClassAvailability } from "@/domains/ticketing/availability";
import { TicketingDomainError } from "@/domains/ticketing/errors";
import {
  aggregateReservationItems,
  assertInventoryInvariant,
  assertUniqueConstraintError,
  computeOrderTotals,
  ensureEventOpenForReservations,
  expireReservationsTx,
  generateInvoiceReference,
  getEventInventoryState,
  getTicketClassInventoryState,
  loadEventForTicketing,
  loadTicketClassesForReservation,
  lockEventRow,
  lockTicketClassRows,
  requireTicketingSelfServicePermission,
} from "@/domains/ticketing/inventory";
import {
  computeExpiresAt,
  normalizeOptionalText,
  now,
  parseCheckoutInput,
  parseClaimWaitlistInput,
  parseCreateReservationInput,
  parseJoinWaitlistInput,
} from "@/domains/ticketing/schemas";
import type {
  CheckoutInput,
  ClaimWaitlistInput,
  CreateReservationInput,
  JoinWaitlistInput,
} from "@/domains/ticketing/types";

export async function createReservation(eventId: string, input: CreateReservationInput) {
  const parsedInput = parseCreateReservationInput(input);
  const normalizedItems = aggregateReservationItems(parsedInput.items);
  const authz = await requireTicketingSelfServicePermission(eventId, "ticketing.reservation.create");
  const event = await loadEventForTicketing(eventId);

  const blockingBan = await findBlockingUserBanForOrganization(event.orgId, authz.session.user.id);
  if (blockingBan) {
    throw new TicketingDomainError(
      403,
      "INVALID_STATE",
      "Your account is currently restricted from booking tickets for this organization.",
    );
  }

  ensureEventOpenForReservations(event);

  const existingReservation = await prisma.reservation.findUnique({
    where: {
      idempotencyKey: parsedInput.idempotencyKey,
    },
    include: {
      items: true,
    },
  });

  if (existingReservation) {
    if (
      existingReservation.eventId === eventId &&
      existingReservation.userId === authz.session.user.id
    ) {
      return existingReservation;
    }

    throw new TicketingDomainError(
      409,
      "UNPROCESSABLE_TICKETING",
      "Reservation idempotency key is already in use.",
    );
  }

  const expiresAt = computeExpiresAt(parsedInput.ttlMinutes);
  const totalRequestedQuantity = normalizedItems.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );

  try {
    const reservation = await prisma.$transaction(async (tx) => {
      await expireReservationsTx(tx, eventId);
      await lockEventRow(tx, eventId);
      await lockTicketClassRows(
        tx,
        normalizedItems.map((item) => item.ticketClassId),
      );

      const ticketClassMap = await loadTicketClassesForReservation(
        eventId,
        normalizedItems.map((item) => item.ticketClassId),
        tx,
      );

      const distinctReservationCurrencies = new Set(
        normalizedItems.map((item) => {
          const tc = ticketClassMap.get(item.ticketClassId)!;
          return (tc.currency || event.organization?.defaultCurrency || "ETB").trim().toUpperCase();
        }),
      );

      if (distinctReservationCurrencies.size > 1) {
        throw new TicketingDomainError(
          422,
          "UNPROCESSABLE_TICKETING",
          `Reservation cannot combine multiple ticket currencies (${Array.from(distinctReservationCurrencies).sort().join(", ")}).`,
        );
      }

      for (const item of normalizedItems) {
        const ticketClass = ticketClassMap.get(item.ticketClassId)!;
        const currentTime = now();

        const inventoryState = await getTicketClassInventoryState(tx, item.ticketClassId);
        assertInventoryInvariant(inventoryState);

        const availability = evaluateTicketClassAvailability(
          {
            status: event.status,
            ticketSalesPaused: event.ticketSalesPaused,
            endAt: event.endAt,
          },
          {
            id: ticketClass.id,
            name: ticketClass.name,
            capacity: ticketClass.capacity,
            perOrderLimit: ticketClass.perOrderLimit,
            salesStartAt: ticketClass.salesStartAt,
            salesEndAt: ticketClass.salesEndAt,
            soldCount: inventoryState.sold,
            activeHoldCount: inventoryState.activeHolds,
          },
          currentTime,
        );

        if (!availability.isAvailable) {
          throw new TicketingDomainError(
            409,
            availability.status === "SOLD_OUT" ? "INVENTORY_UNAVAILABLE" : "INVALID_STATE",
            availability.reason ?? `Ticket class ${ticketClass.name} is unavailable.`,
          );
        }

        if (item.quantity > ticketClass.perOrderLimit) {
          throw new TicketingDomainError(
            422,
            "UNPROCESSABLE_TICKETING",
            `Requested quantity exceeds per-order limit for ticket class ${ticketClass.name}.`,
          );
        }

        if (ticketClass.hidden) {
          const expectedCode = normalizeOptionalText(ticketClass.unlockCode ?? undefined);
          const suppliedCode = normalizeOptionalText(item.accessCode);

          if (!expectedCode || suppliedCode !== expectedCode) {
            throw new TicketingDomainError(
              403,
              "UNPROCESSABLE_TICKETING",
              `Access code is required for hidden ticket class ${ticketClass.name}.`,
            );
          }
        }

        if (inventoryState.available < item.quantity) {
          throw new TicketingDomainError(
            409,
            "INVENTORY_UNAVAILABLE",
            `Insufficient inventory for ticket class ${ticketClass.name}.`,
          );
        }
      }

      const eventInventory = await getEventInventoryState(
        tx,
        eventId,
        event.totalCapacity,
      );

      if (eventInventory) {
        assertInventoryInvariant(eventInventory);

        if (eventInventory.available < totalRequestedQuantity) {
          throw new TicketingDomainError(
            409,
            "INVENTORY_UNAVAILABLE",
            "Insufficient event-level capacity for this reservation.",
          );
        }
      }

      return tx.reservation.create({
        data: {
          eventId,
          userId: authz.session.user.id,
          status: ReservationStatus.PENDING,
          expiresAt,
          source: parsedInput.source,
          idempotencyKey: parsedInput.idempotencyKey,
          items: {
            create: normalizedItems.map((item) => ({
              ticketClassId: item.ticketClassId,
              quantity: item.quantity,
            })),
          },
        },
        include: {
          items: true,
        },
      });
    }, {
      maxWait: 10000,
      timeout: 15000,
    });

    await writeAuditEvent({
      actorId: authz.session.user.id,
      action: "ticketing.reservation.created",
      scopeType: ScopeType.EVENT,
      scopeId: eventId,
      targetType: "Reservation",
      targetId: reservation.id,
      newValue: {
        expiresAt: reservation.expiresAt.toISOString(),
        itemCount: reservation.items.length,
      },
    });

    return reservation;
  } catch (error) {
    if (assertUniqueConstraintError(error, "idempotencyKey")) {
      const retryReservation = await prisma.reservation.findUnique({
        where: {
          idempotencyKey: parsedInput.idempotencyKey,
        },
        include: {
          items: true,
        },
      });

      if (
        retryReservation &&
        retryReservation.eventId === eventId &&
        retryReservation.userId === authz.session.user.id
      ) {
        return retryReservation;
      }

      throw new TicketingDomainError(
        409,
        "UNPROCESSABLE_TICKETING",
        "Reservation idempotency key is already in use.",
      );
    }

    throw error;
  }
}

export async function getActiveReservationForUser(eventId: string) {
  const authz = await requireTicketingSelfServicePermission(eventId, "ticketing.reservation.active.read");

  return prisma.reservation.findFirst({
    where: {
      eventId,
      userId: authz.session.user.id,
      status: ReservationStatus.PENDING,
      expiresAt: {
        gt: now(),
      },
    },
    include: {
      items: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

export async function expireStaleReservations(eventId?: string) {
  const updated = await prisma.$transaction(async (tx) => expireReservationsTx(tx, eventId));

  return {
    expired: updated,
  };
}

export async function joinWaitlist(eventId: string, input: JoinWaitlistInput) {
  const parsedInput = parseJoinWaitlistInput(input);
  const authz = await requireTicketingSelfServicePermission(eventId, "ticketing.waitlist.join");

  const ticketClass = await prisma.ticketClass.findFirst({
    where: {
      eventId,
      id: parsedInput.ticketClassId,
    },
    select: {
      id: true,
    },
  });

  if (!ticketClass) {
    throw new TicketingDomainError(
      404,
      "TICKET_CLASS_NOT_FOUND",
      "Ticket class not found for waitlist join.",
    );
  }

  const existing = await prisma.waitlistEntry.findFirst({
    where: {
      eventId,
      ticketClassId: parsedInput.ticketClassId,
      userId: authz.session.user.id,
      status: {
        in: [WaitlistStatus.WAITING, WaitlistStatus.NOTIFIED],
      },
    },
  });

  if (existing) {
    return existing;
  }

  const currentMax = await prisma.waitlistEntry.aggregate({
    where: {
      eventId,
      ticketClassId: parsedInput.ticketClassId,
    },
    _max: {
      priority: true,
    },
  });

  const waitlistEntry = await prisma.waitlistEntry.create({
    data: {
      eventId,
      ticketClassId: parsedInput.ticketClassId,
      userId: authz.session.user.id,
      priority: (currentMax._max.priority ?? 0) + 1,
      status: WaitlistStatus.WAITING,
    },
  });

  await writeAuditEvent({
    actorId: authz.session.user.id,
    action: "ticketing.waitlist.joined",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "WaitlistEntry",
    targetId: waitlistEntry.id,
    newValue: {
      ticketClassId: waitlistEntry.ticketClassId,
      priority: waitlistEntry.priority,
    },
  });

  return waitlistEntry;
}

export async function claimWaitlistSpot(eventId: string, input: ClaimWaitlistInput) {
  const parsedInput = parseClaimWaitlistInput(input);
  const authz = await requireTicketingSelfServicePermission(eventId, "ticketing.waitlist.claim");

  const waitlistEntry = await prisma.waitlistEntry.findFirst({
    where: {
      eventId,
      ticketClassId: parsedInput.ticketClassId,
      userId: authz.session.user.id,
      status: WaitlistStatus.NOTIFIED,
      claimExpiresAt: {
        gt: now(),
      },
    },
  });

  if (!waitlistEntry) {
    throw new TicketingDomainError(
      404,
      "WAITLIST_ENTRY_NOT_FOUND",
      "No active notified waitlist entry found for this ticket class.",
    );
  }

  const reservation = await createReservation(eventId, {
    idempotencyKey: parsedInput.idempotencyKey,
    source: "waitlist-claim",
    ttlMinutes: 10,
    items: [
      {
        ticketClassId: parsedInput.ticketClassId,
        quantity: 1,
      },
    ],
  });

  await prisma.waitlistEntry.update({
    where: {
      id: waitlistEntry.id,
    },
    data: {
      status: WaitlistStatus.CLAIMED,
    },
  });

  await writeAuditEvent({
    actorId: authz.session.user.id,
    action: "ticketing.waitlist.claimed",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "WaitlistEntry",
    targetId: waitlistEntry.id,
    newValue: {
      reservationId: reservation.id,
    },
  });

  return reservation;
}

export async function promoteWaitlist(eventId: string) {
  const event = await loadEventForTicketing(eventId);

  const promotedEntries = await prisma.$transaction(async (tx) => {
    await expireReservationsTx(tx, eventId);
    await lockEventRow(tx, eventId);

    const waitingEntries = await tx.waitlistEntry.findMany({
      where: {
        eventId,
        status: WaitlistStatus.WAITING,
      },
      orderBy: {
        priority: "asc",
      },
      take: 100,
    });

    await lockTicketClassRows(
      tx,
      waitingEntries.map((entry) => entry.ticketClassId),
    );

    const perClassAvailable = new Map<string, number>();

    for (const ticketClassId of new Set(waitingEntries.map((entry) => entry.ticketClassId))) {
      const inventoryState = await getTicketClassInventoryState(tx, ticketClassId);
      assertInventoryInvariant(inventoryState);
      perClassAvailable.set(ticketClassId, inventoryState.available);
    }

    const eventInventory = await getEventInventoryState(tx, eventId, event.totalCapacity);
    if (eventInventory) {
      assertInventoryInvariant(eventInventory);
    }

    let eventAvailability = eventInventory?.available ?? Number.POSITIVE_INFINITY;

    const promoted: Array<{
      id: string;
      userId: string;
      ticketClassId: string;
      claimExpiresAt: Date;
    }> = [];

    for (const entry of waitingEntries) {
      const classAvailability = perClassAvailable.get(entry.ticketClassId) ?? 0;

      if (classAvailability <= 0 || eventAvailability <= 0) {
        continue;
      }

      const claimExpiresAt = new Date(Date.now() + 30 * 60 * 1000);

      await tx.waitlistEntry.update({
        where: {
          id: entry.id,
        },
        data: {
          status: WaitlistStatus.NOTIFIED,
          notifiedAt: now(),
          claimExpiresAt,
        },
      });

      perClassAvailable.set(entry.ticketClassId, classAvailability - 1);
      eventAvailability -= 1;

      promoted.push({
        id: entry.id,
        userId: entry.userId,
        ticketClassId: entry.ticketClassId,
        claimExpiresAt,
      });
    }

    return promoted;
  });

  const ticketClassById = new Map(
    (
      await prisma.ticketClass.findMany({
        where: {
          id: {
            in: Array.from(new Set(promotedEntries.map((entry) => entry.ticketClassId))),
          },
        },
        select: {
          id: true,
          name: true,
        },
      })
    ).map((ticketClass) => [ticketClass.id, ticketClass.name]),
  );

  for (const entry of promotedEntries) {
    await writeAuditEvent({
      action: "ticketing.waitlist.notified",
      scopeType: ScopeType.EVENT,
      scopeId: eventId,
      targetType: "WaitlistEntry",
      targetId: entry.id,
    });

    void enqueueSystemNotification({
      eventId,
      userIds: [entry.userId],
      type: NotificationType.WAITLIST_PROMOTED,
      subject: `Waitlist spot opened for ${event.title}`,
      content: "A ticket is now available for claim. Complete checkout before the claim window expires.",
      idempotencyKeyBase: `txn:waitlist-promoted:${entry.id}`,
      metadata: {
        eventTitle: event.title,
        ticketClassName: ticketClassById.get(entry.ticketClassId) ?? "Ticket",
        claimExpiresAt: entry.claimExpiresAt.toISOString(),
        claimUrl: `${env.NEXT_PUBLIC_APP_URL}/attendee/dashboard`,
      },
      maxAttempts: 6,
    }).catch((error) => {
      console.warn("Failed to enqueue waitlist promotion notification", {
        entryId: entry.id,
        eventId,
        error: error instanceof Error ? error.message : "unknown",
      });
    });
  }

  return {
    promoted: promotedEntries.length,
    promotedIds: promotedEntries.map((entry) => entry.id),
  };
}

async function assertNoDuplicatePurchase(
  eventId: string,
  buyerUserId: string,
  fingerprint?: string,
) {
  const duplicateOrder = await prisma.order.findFirst({
    where: {
      eventId,
      buyerUserId,
      status: OrderStatus.COMPLETED,
      ...(fingerprint
        ? {
            checkoutSessionFingerprint: fingerprint,
          }
        : {}),
    },
    select: {
      id: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  if (duplicateOrder) {
    throw new TicketingDomainError(
      409,
      "DUPLICATE_PURCHASE",
      "Duplicate purchase detected for this buyer and checkout fingerprint.",
    );
  }
}

export async function createCheckoutOrder(eventId: string, reservationId: string, input: CheckoutInput) {
  const parsedInput = parseCheckoutInput(input);
  const authz = await requireTicketingSelfServicePermission(eventId, "ticketing.checkout.create");

  const reservation = await prisma.reservation.findFirst({
    where: {
      id: reservationId,
      eventId,
      userId: authz.session.user.id,
    },
    include: {
      items: true,
      order: true,
    },
  });

  if (!reservation) {
    throw new TicketingDomainError(
      404,
      "RESERVATION_NOT_FOUND",
      "Reservation not found for checkout.",
    );
  }

  if (reservation.status !== ReservationStatus.PENDING) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "Only pending reservations can be checked out.",
    );
  }

  if (reservation.expiresAt.getTime() <= Date.now()) {
    await prisma.reservation.update({
      where: {
        id: reservation.id,
      },
      data: {
        status: ReservationStatus.EXPIRED,
      },
    });

    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "Reservation has expired.",
    );
  }

  if (reservation.order) {
    return reservation.order;
  }

  if (!parsedInput.allowDuplicatePurchase) {
    await assertNoDuplicatePurchase(
      eventId,
      authz.session.user.id,
      parsedInput.checkoutSessionFingerprint,
    );
  }

  const ticketClassMap = await loadTicketClassesForReservation(
    eventId,
    reservation.items.map((item) => item.ticketClassId),
  );

  const totals = computeOrderTotals(ticketClassMap, reservation.items, parsedInput.promoCode);
  const event = await loadEventForTicketing(eventId);

  const blockingBan = await findBlockingUserBanForOrganization(event.orgId, authz.session.user.id);
  if (blockingBan) {
    throw new TicketingDomainError(
      403,
      "INVALID_STATE",
      "Your account is currently restricted from checkout for this organization.",
    );
  }

  const orgCurrency = (event.organization?.defaultCurrency ?? "ETB").trim().toUpperCase();
  const distinctCurrencies = new Set(
    reservation.items.map((item) => {
      const raw = ticketClassMap.get(item.ticketClassId)?.currency ?? orgCurrency;
      return raw.trim().toUpperCase() || orgCurrency;
    }),
  );

  if (distinctCurrencies.size > 1) {
    throw new TicketingDomainError(
      422,
      "UNPROCESSABLE_TICKETING",
      `Checkout reservation cannot mix ticket classes with multiple currencies (${Array.from(distinctCurrencies).sort().join(", ")}).`,
    );
  }

  const currency = distinctCurrencies.values().next().value ?? orgCurrency;

  let order;
  try {
    order = await prisma.order.create({
      data: {
        orgId: event.orgId,
        eventId,
        reservationId: reservation.id,
        buyerUserId: authz.session.user.id,
        buyerSnapshot: {
          ...parsedInput.buyer,
        },
        attendeeSnapshot: parsedInput.attendees as unknown as Prisma.InputJsonValue,
        customFieldResponses:
          parsedInput.customFields as Prisma.InputJsonValue | undefined,
        promoCode: parsedInput.promoCode,
        referralCode: parsedInput.referralCode,
        invoiceRequested: parsedInput.invoiceRequested ?? false,
        invoiceReference: parsedInput.invoiceRequested
          ? generateInvoiceReference(reservation.id)
          : undefined,
        checkoutSessionFingerprint: parsedInput.checkoutSessionFingerprint,
        status: OrderStatus.PENDING,
        subtotalAmount: totals.subtotal,
        taxAmount: totals.tax,
        feeAmount: totals.fee,
        discountAmount: totals.discount,
        totalAmount: totals.total,
        currency,
      },
    });
  } catch (error) {
    if (assertUniqueConstraintError(error, "reservationId")) {
      const existingOrder = await prisma.order.findUnique({
        where: {
          reservationId: reservation.id,
        },
      });

      if (existingOrder) {
        return existingOrder;
      }
    }

    throw error;
  }

  await writeAuditEvent({
    actorId: authz.session.user.id,
    action: "ticketing.checkout.order_created",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Order",
    targetId: order.id,
    newValue: {
      reservationId: order.reservationId,
      totalAmount: order.totalAmount.toString(),
      currency: order.currency,
      promoCode: order.promoCode,
      referralCode: order.referralCode,
      invoiceRequested: order.invoiceRequested,
    },
  });

  return order;
}

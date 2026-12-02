import {
  EventStatus,
  NotificationType,
  Prisma,
  Role,
  ScopeType,
} from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { getServerSessionOrNull, resolveActiveContext } from "@/core/auth/session";
import { prisma } from "@/core/db/prisma";
import { env } from "@/core/env";
import { EventDomainError } from "@/domains/events/errors";
import { listAllowedTransitions } from "@/domains/events/lifecycle";
import {
  parseEventExperienceInput,
  parseEventGateInput,
  parseEventSalesPauseInput,
  parseEventSessionInput,
  parseEventStaffAssignmentInput,
  parseEventTicketClassInput,
} from "@/domains/events/schemas";
import {
  assertEditableStatus,
  loadEventOrThrow,
  redactEventStaffPii,
  requireEventAccess,
  type EventDetailSnapshot,
  type EventsOverviewSnapshot,
} from "@/domains/events/store";
import type {
  EventExperienceInput,
  EventGateInput,
  EventListItem,
  EventSalesPauseInput,
  EventSessionInput,
  EventStaffAssignmentInput,
  EventTicketClassInput,
} from "@/domains/events/types";
import { canAccess, getPermissions } from "@/domains/identity/permissions";
import { ROLE_DEFAULT_PERMISSIONS } from "@/domains/identity/types";
import { enqueueSystemNotification } from "@/domains/notifications/service";

export async function createEventSession(
  eventId: string,
  input: EventSessionInput,
) {
  const parsedInput = parseEventSessionInput(input);
  const event = await loadEventOrThrow(eventId);
  const { session } = await requireEventAccess(
    eventId,
    "event.manage",
    "event.session.create",
  );

  assertEditableStatus(event.status);

  if (
    parsedInput.startAt.getTime() < event.startAt.getTime() ||
    parsedInput.endAt.getTime() > event.endAt.getTime()
  ) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Session schedule must be within the event start and end window.",
    );
  }

  const createdSession = await prisma.$transaction(async (tx) => {
    const newSession = await tx.eventSession.create({
      data: {
        eventId,
        title: parsedInput.title,
        startAt: parsedInput.startAt,
        endAt: parsedInput.endAt,
        room: parsedInput.room,
        capacity: parsedInput.capacity,
        waitlistEnabled: parsedInput.waitlistEnabled,
      },
    });

    await tx.event.update({
      where: {
        id: eventId,
      },
      data: {
        version: {
          increment: 1,
        },
      },
    });

    return newSession;
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "event.session.created",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "EventSession",
    targetId: createdSession.id,
    newValue: {
      title: createdSession.title,
      startAt: createdSession.startAt.toISOString(),
      endAt: createdSession.endAt.toISOString(),
      capacity: createdSession.capacity,
      waitlistEnabled: createdSession.waitlistEnabled,
    },
  });

  return createdSession;
}

export async function createEventGate(eventId: string, input: EventGateInput) {
  const parsedInput = parseEventGateInput(input);
  const event = await loadEventOrThrow(eventId);
  const { session } = await requireEventAccess(
    eventId,
    "event.manage",
    "event.gate.create",
  );

  assertEditableStatus(event.status);

  const ticketClassesById = new Map(
    event.ticketClasses.map((ticketClass) => [ticketClass.id, ticketClass.name]),
  );

  if (
    ticketClassesById.size > 0 &&
    parsedInput.allowedTicketClassIds.length === 0
  ) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "At least one ticket class must be mapped when creating a gate.",
    );
  }

  const invalidTicketClassIds = parsedInput.allowedTicketClassIds.filter(
    (ticketClassId) => !ticketClassesById.has(ticketClassId),
  );

  if (invalidTicketClassIds.length > 0) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "One or more selected ticket classes do not belong to this event.",
    );
  }

  const gate = await prisma.$transaction(async (tx) => {
    const createdGate = await tx.gate.create({
      data: {
        eventId,
        name: parsedInput.name,
        code: parsedInput.code,
      },
    });

    if (parsedInput.allowedTicketClassIds.length > 0) {
      await tx.gateTicketClassAccess.createMany({
        data: parsedInput.allowedTicketClassIds.map((ticketClassId) => ({
          eventId,
          gateId: createdGate.id,
          ticketClassId,
        })),
      });
    }

    await tx.event.update({
      where: {
        id: eventId,
      },
      data: {
        version: {
          increment: 1,
        },
      },
    });

    return createdGate;
  });

  const allowedTicketClassNames = parsedInput.allowedTicketClassIds
    .map((ticketClassId) => ticketClassesById.get(ticketClassId))
    .filter((value): value is string => Boolean(value));

  await writeAuditEvent({
    actorId: session.user.id,
    action: "event.gate.created",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Gate",
    targetId: gate.id,
    newValue: {
      name: gate.name,
      code: gate.code,
      allowedTicketClassIds: parsedInput.allowedTicketClassIds,
      allowedTicketClassNames,
    },
  });

  return gate;
}

export async function assignEventStaff(
  eventId: string,
  input: EventStaffAssignmentInput,
) {
  const parsedInput = parseEventStaffAssignmentInput(input);
  const event = await loadEventOrThrow(eventId);
  const { session } = await requireEventAccess(
    eventId,
    "event.manage",
    "event.staff.assign",
  );

  const user = await prisma.user.findUnique({
    where: {
      email: parsedInput.staffEmail,
    },
    select: {
      id: true,
      name: true,
      email: true,
    },
  });

  if (!user) {
    throw new EventDomainError(
      404,
      "STAFF_NOT_FOUND",
      "No user found with the provided staff email.",
    );
  }

  const gate = parsedInput.gateId
    ? await prisma.gate.findFirst({
        where: {
          id: parsedInput.gateId,
          eventId,
        },
        select: {
          id: true,
          name: true,
        },
      })
    : null;

  if (parsedInput.gateId && !gate) {
    throw new EventDomainError(
      404,
      "GATE_NOT_FOUND",
      "Gate not found in the selected event.",
    );
  }

  const assignment = await prisma.$transaction(async (tx) => {
    await tx.roleBinding.upsert({
      where: {
        userId_role_scopeType_scopeId: {
          userId: user.id,
          role: Role.STAFF,
          scopeType: ScopeType.EVENT,
          scopeId: eventId,
        },
      },
      update: {
        permissions: ROLE_DEFAULT_PERMISSIONS[Role.STAFF],
        organizationId: event.orgId,
        eventId,
      },
      create: {
        userId: user.id,
        role: Role.STAFF,
        scopeType: ScopeType.EVENT,
        scopeId: eventId,
        permissions: ROLE_DEFAULT_PERMISSIONS[Role.STAFF],
        organizationId: event.orgId,
        eventId,
      },
    });

    if (!gate) {
      return null;
    }

    return tx.gateStaffAssignment.upsert({
      where: {
        gateId_userId: {
          gateId: gate.id,
          userId: user.id,
        },
      },
      update: {
        assignmentRole: parsedInput.assignmentRole,
      },
      create: {
        gateId: gate.id,
        eventId,
        userId: user.id,
        assignmentRole: parsedInput.assignmentRole,
      },
    });
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "event.staff.assigned",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "User",
    targetId: user.id,
    newValue: {
      staffEmail: user.email,
      gateId: assignment?.gateId,
      assignmentRole: assignment?.assignmentRole ?? parsedInput.assignmentRole,
    },
  });

  void enqueueSystemNotification({
    orgId: event.orgId,
    eventId,
    userIds: [user.id],
    type: NotificationType.STAFF_ASSIGNED,
    subject: `You were assigned as staff for ${event.title}`,
    content: "Your staff access has been granted for this event.",
    idempotencyKeyBase: `txn:staff-assigned:${eventId}:${user.id}:${gate?.id ?? "event"}`,
    metadata: {
      eventTitle: event.title,
      gateName: gate?.name,
      assignmentRole: assignment?.assignmentRole ?? parsedInput.assignmentRole,
      assignedByName: session.user.name,
      dashboardUrl: `${env.NEXT_PUBLIC_APP_URL}/staff/dashboard`,
    },
    maxAttempts: 6,
  }).catch((error) => {
    console.warn("Failed to enqueue staff assignment notification", {
      eventId,
      userId: user.id,
      error: error instanceof Error ? error.message : "unknown",
    });
  });

  return {
    staff: user,
    gateAssignment: assignment,
  };
}

export async function createEventTicketClass(
  eventId: string,
  input: EventTicketClassInput,
) {
  const parsedInput = parseEventTicketClassInput(input);
  const event = await loadEventOrThrow(eventId);
  const { session } = await requireEventAccess(
    eventId,
    "event.manage",
    "event.ticket_class.create",
  );

  assertEditableStatus(event.status);

  if (
    parsedInput.salesStartAt.getTime() < event.startAt.getTime() ||
    parsedInput.salesEndAt.getTime() > event.endAt.getTime()
  ) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Ticket sales window must be within the event schedule window.",
    );
  }

  if (event.totalCapacity !== null) {
    const allocatedCapacity = event.ticketClasses.reduce(
      (total, ticketClass) => total + ticketClass.capacity,
      0,
    );

    if (allocatedCapacity + parsedInput.capacity > event.totalCapacity) {
      throw new EventDomainError(
        422,
        "UNPROCESSABLE_EVENT",
        "Ticket class capacity exceeds event total capacity.",
      );
    }
  }

  const createdTicketClass = await prisma.$transaction(async (tx) => {
    const ticketClass = await tx.ticketClass.create({
      data: {
        eventId,
        name: parsedInput.name,
        type: parsedInput.type,
        price: parsedInput.price,
        currency: parsedInput.currency,
        salesStartAt: parsedInput.salesStartAt,
        salesEndAt: parsedInput.salesEndAt,
        capacity: parsedInput.capacity,
        perOrderLimit: parsedInput.perOrderLimit,
        hidden: parsedInput.hidden,
        releaseStrategy: parsedInput.releaseStrategy,
        unlockCode: parsedInput.unlockCode,
        dynamicPricingConfig: parsedInput.dynamicPricingConfig,
        bulkPricingConfig: parsedInput.bulkPricingConfig,
      },
    });

    await tx.event.update({
      where: {
        id: eventId,
      },
      data: {
        version: {
          increment: 1,
        },
      },
    });

    return ticketClass;
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "event.ticket_class.created",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "TicketClass",
    targetId: createdTicketClass.id,
    newValue: {
      name: createdTicketClass.name,
      type: createdTicketClass.type,
      price: createdTicketClass.price.toString(),
      currency: createdTicketClass.currency,
      capacity: createdTicketClass.capacity,
      perOrderLimit: createdTicketClass.perOrderLimit,
      hidden: createdTicketClass.hidden,
      releaseStrategy: createdTicketClass.releaseStrategy,
      salesStartAt: createdTicketClass.salesStartAt.toISOString(),
      salesEndAt: createdTicketClass.salesEndAt.toISOString(),
    },
  });

  return createdTicketClass;
}

export async function updateEventExperience(
  eventId: string,
  input: EventExperienceInput,
) {
  const parsedInput = parseEventExperienceInput(input);
  const event = await loadEventOrThrow(eventId);
  const { session } = await requireEventAccess(
    eventId,
    "event.manage",
    "event.experience.update",
  );

  assertEditableStatus(event.status);

  let updated;

  try {
    updated = await prisma.event.update({
      where: {
        id: eventId,
      },
      data: {
        slug: parsedInput.slug,
        brandingTheme: parsedInput.brandingTheme,
        brandingLogoUrl: parsedInput.brandingLogoUrl,
        brandingPrimaryColor: parsedInput.brandingPrimaryColor,
        brandingAccentColor: parsedInput.brandingAccentColor,
        registrationFormConfig: parsedInput.registrationFormConfig,
        confirmationEmailTemplate: parsedInput.confirmationEmailTemplate,
        reminderEmailTemplate: parsedInput.reminderEmailTemplate,
        reminderLeadHours: parsedInput.reminderLeadHours,
        organizerAnnouncementTemplate: parsedInput.organizerAnnouncementTemplate,
        shareMessage: parsedInput.shareMessage,
        referralEnabled: parsedInput.referralEnabled,
        referralDefaultCode: parsedInput.referralDefaultCode,
        campaignTrackingEnabled: parsedInput.campaignTrackingEnabled,
        version: {
          increment: 1,
        },
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new EventDomainError(
        409,
        "UNPROCESSABLE_EVENT",
        "Custom URL slug is already in use by another event.",
      );
    }

    throw error;
  }

  await writeAuditEvent({
    actorId: session.user.id,
    action: "event.experience.updated",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Event",
    targetId: eventId,
    oldValue: {
      slug: event.slug,
      brandingTheme: event.brandingTheme,
      referralEnabled: event.referralEnabled,
      campaignTrackingEnabled: event.campaignTrackingEnabled,
    },
    newValue: {
      slug: updated.slug,
      brandingTheme: updated.brandingTheme,
      referralEnabled: updated.referralEnabled,
      campaignTrackingEnabled: updated.campaignTrackingEnabled,
    },
  });

  return updated;
}

export async function setEventTicketSalesPaused(
  eventId: string,
  input: EventSalesPauseInput,
) {
  const parsedInput = parseEventSalesPauseInput(input);
  const event = await loadEventOrThrow(eventId);
  const { session } = await requireEventAccess(
    eventId,
    "event.manage",
    "event.ticket_sales.control",
  );

  const canControlSales = new Set<EventStatus>([
    EventStatus.PUBLISHED,
    EventStatus.LIVE,
    EventStatus.POSTPONED,
  ]);

  if (!canControlSales.has(event.status)) {
    throw new EventDomainError(
      409,
      "INVALID_TRANSITION",
      "Ticket sales control is available only for published, live, or postponed events.",
    );
  }

  if (event.ticketSalesPaused === parsedInput.paused) {
    return prisma.event.findUniqueOrThrow({
      where: {
        id: eventId,
      },
    });
  }

  const updated = await prisma.event.update({
    where: {
      id: eventId,
    },
    data: {
      ticketSalesPaused: parsedInput.paused,
      version: {
        increment: 1,
      },
    },
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: parsedInput.paused
      ? "event.ticket_sales.paused"
      : "event.ticket_sales.resumed",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Event",
    targetId: eventId,
    reason: parsedInput.reason,
    oldValue: {
      ticketSalesPaused: event.ticketSalesPaused,
    },
    newValue: {
      ticketSalesPaused: updated.ticketSalesPaused,
    },
  });

  return updated;
}

export async function getEventsOverviewSnapshot(): Promise<EventsOverviewSnapshot | null> {
  const session = await getServerSessionOrNull();

  if (!session) {
    return null;
  }

  const activeContext = resolveActiveContext(session, session.user.id);

  if (!activeContext) {
    return null;
  }

  const resolution = await getPermissions(session.user.id, activeContext);
  const canReadEvents = canAccess(resolution, "event.read");
  const canManageEvents = canAccess(resolution, "event.manage");

  let events: EventListItem[] = [];

  if (canReadEvents) {
    if (activeContext.type === ScopeType.ORGANIZATION) {
      events = await prisma.event.findMany({
        where: {
          orgId: activeContext.id,
        },
        orderBy: {
          startAt: "asc",
        },
        take: 40,
      });
    } else if (activeContext.type === ScopeType.EVENT) {
      events = await prisma.event.findMany({
        where: {
          id: activeContext.id,
        },
      });
    } else if (activeContext.type === ScopeType.PLATFORM) {
      events = await prisma.event.findMany({
        orderBy: {
          createdAt: "desc",
        },
        take: 40,
      });
    } else if (activeContext.type === ScopeType.PERSONAL) {
      events = await prisma.event.findMany({
        where: {
          createdBy: session.user.id,
        },
        orderBy: {
          createdAt: "desc",
        },
        take: 40,
      });
    }
  }

  return {
    session,
    activeContext,
    canReadEvents,
    canManageEvents,
    events,
  };
}

export async function getEventDetailSnapshot(
  eventId: string,
): Promise<EventDetailSnapshot | null> {
  const event = await loadEventOrThrow(eventId);
  const { session, resolution } = await requireEventAccess(
    eventId,
    "event.read",
    "event.detail.view",
  );

  const canManageEvent = canAccess(resolution, "event.manage");
  const eventDetail = canManageEvent ? event : redactEventStaffPii(event);

  return {
    session,
    event: eventDetail,
    canManageEvent,
    transitions: canManageEvent ? listAllowedTransitions(event.status) : [],
  };
}

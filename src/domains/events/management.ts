import {
  EventStatus,
  NotificationType,
  Role,
  ScopeType,
  TicketStatus,
} from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { prisma } from "@/core/db/prisma";
import { env } from "@/core/env";
import { EventDomainError } from "@/domains/events/errors";
import {
  assertTransitionAllowed,
  requiresReasonForTransition,
  requiresVerifiedOrganization,
} from "@/domains/events/lifecycle";
import {
  parseEventBasicsInput,
  parseEventDraftInput,
  parseEventTransitionInput,
} from "@/domains/events/schemas";
import {
  assertEditableStatus,
  assertReadyForPublish,
  assertReadyForReview,
  loadEventOrThrow,
  requireEventAccess,
  requireOrganizationAuthoringContext,
} from "@/domains/events/store";
import type {
  EventBasicsInput,
  EventDraftInput,
  EventDuplicateMode,
  EventTransitionInput,
} from "@/domains/events/types";
import {
  createAccessContext,
  requireVerifiedOrganization as requireVerifiedOrganizationGuard,
} from "@/domains/identity/guards";
import { ROLE_DEFAULT_PERMISSIONS } from "@/domains/identity/types";
import {
  findBlockingUserBanForOrganization,
  findGlobalOrganizationBan,
} from "@/domains/moderation/service";
import { enqueueSystemNotification } from "@/domains/notifications/service";

export async function createEventDraft(input: EventDraftInput) {
  const parsedInput = parseEventDraftInput(input);
  const { session, context } = await requireOrganizationAuthoringContext(
    "event.draft.create",
  );

  const event = await prisma.$transaction(async (tx) => {
    const createdEvent = await tx.event.create({
      data: {
        orgId: context.id,
        title: parsedInput.title,
        category: parsedInput.category,
        description: parsedInput.description,
        coverImageUrl: parsedInput.coverImageUrl,
        galleryImages: parsedInput.galleryImages,
        venueMode: parsedInput.venueMode,
        registrationType: parsedInput.registrationType,
        venueName: parsedInput.venueName,
        venueAddress: parsedInput.venueAddress,
        virtualMeetingUrl: parsedInput.virtualMeetingUrl,
        totalCapacity: parsedInput.totalCapacity,
        waitlistEnabled: parsedInput.waitlistEnabled,
        status: EventStatus.DRAFT,
        visibility: parsedInput.visibility,
        startAt: parsedInput.startAt,
        endAt: parsedInput.endAt,
        timezone: parsedInput.timezone,
        publishAt: parsedInput.publishAt,
        createdBy: session.user.id,
      },
    });

    await tx.roleBinding.upsert({
      where: {
        userId_role_scopeType_scopeId: {
          userId: session.user.id,
          role: Role.ORGANIZER,
          scopeType: ScopeType.EVENT,
          scopeId: createdEvent.id,
        },
      },
      update: {
        permissions: ROLE_DEFAULT_PERMISSIONS[Role.ORGANIZER],
        organizationId: context.id,
        eventId: createdEvent.id,
      },
      create: {
        userId: session.user.id,
        role: Role.ORGANIZER,
        scopeType: ScopeType.EVENT,
        scopeId: createdEvent.id,
        permissions: ROLE_DEFAULT_PERMISSIONS[Role.ORGANIZER],
        organizationId: context.id,
        eventId: createdEvent.id,
      },
    });

    if (parsedInput.seedSession) {
      await tx.eventSession.create({
        data: {
          eventId: createdEvent.id,
          title: parsedInput.seedSession.title,
          startAt: parsedInput.startAt,
          endAt: parsedInput.endAt,
          room: parsedInput.seedSession.room,
          capacity: parsedInput.seedSession.capacity,
          waitlistEnabled: parsedInput.seedSession.waitlistEnabled,
        },
      });
    }

    return createdEvent;
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "event.draft.created",
    scopeType: ScopeType.ORGANIZATION,
    scopeId: context.id,
    targetType: "Event",
    targetId: event.id,
    newValue: {
      title: event.title,
      category: event.category,
      status: event.status,
      visibility: event.visibility,
      coverImageUrl: event.coverImageUrl,
      venueMode: event.venueMode,
      registrationType: event.registrationType,
      totalCapacity: event.totalCapacity,
      waitlistEnabled: event.waitlistEnabled,
    },
  });

  return event;
}

export async function updateEventBasics(eventId: string, input: EventBasicsInput) {
  const parsedInput = parseEventBasicsInput(input);
  const event = await loadEventOrThrow(eventId);

  const { session } = await requireEventAccess(
    eventId,
    "event.manage",
    "event.basics.update",
  );
  assertEditableStatus(event.status);

  const updated = await prisma.event.update({
    where: {
      id: eventId,
    },
    data: {
      title: parsedInput.title,
      ...(parsedInput.category !== undefined ? { category: parsedInput.category } : {}),
      description: parsedInput.description,
      coverImageUrl: parsedInput.coverImageUrl,
      galleryImages: parsedInput.galleryImages,
      visibility: parsedInput.visibility,
      venueMode: parsedInput.venueMode,
      registrationType: parsedInput.registrationType,
      venueName: parsedInput.venueName,
      venueAddress: parsedInput.venueAddress,
      virtualMeetingUrl: parsedInput.virtualMeetingUrl,
      totalCapacity: parsedInput.totalCapacity,
      waitlistEnabled: parsedInput.waitlistEnabled,
      timezone: parsedInput.timezone,
      startAt: parsedInput.startAt,
      endAt: parsedInput.endAt,
      publishAt: parsedInput.publishAt,
      version: {
        increment: 1,
      },
    },
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "event.basics.updated",
    scopeType: ScopeType.EVENT,
    scopeId: updated.id,
    targetType: "Event",
    targetId: updated.id,
    oldValue: {
      title: event.title,
      category: event.category,
      coverImageUrl: event.coverImageUrl,
      visibility: event.visibility,
      venueMode: event.venueMode,
      registrationType: event.registrationType,
      venueName: event.venueName,
      venueAddress: event.venueAddress,
      virtualMeetingUrl: event.virtualMeetingUrl,
      totalCapacity: event.totalCapacity,
      waitlistEnabled: event.waitlistEnabled,
      startAt: event.startAt.toISOString(),
      endAt: event.endAt.toISOString(),
      timezone: event.timezone,
      version: event.version,
    },
    newValue: {
      title: updated.title,
      category: updated.category,
      coverImageUrl: updated.coverImageUrl,
      visibility: updated.visibility,
      venueMode: updated.venueMode,
      registrationType: updated.registrationType,
      venueName: updated.venueName,
      venueAddress: updated.venueAddress,
      virtualMeetingUrl: updated.virtualMeetingUrl,
      totalCapacity: updated.totalCapacity,
      waitlistEnabled: updated.waitlistEnabled,
      startAt: updated.startAt.toISOString(),
      endAt: updated.endAt.toISOString(),
      timezone: updated.timezone,
      version: updated.version,
    },
  });

  return updated;
}

export async function transitionEventStatus(
  eventId: string,
  input: EventTransitionInput,
) {
  const transition = parseEventTransitionInput(input);
  const event = await prisma.event.findUnique({
    where: {
      id: eventId,
    },
  });

  if (!event) {
    throw new EventDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  const context = createAccessContext(ScopeType.EVENT, eventId);
  const { session } = await requireEventAccess(
    eventId,
    "event.manage",
    "event.lifecycle.transition",
  );

  assertTransitionAllowed(event.status, transition.nextStatus);

  if (requiresReasonForTransition(transition.nextStatus) && !transition.reason) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      `A reason is required for ${transition.nextStatus.toLowerCase()} transitions.`,
    );
  }

  if (transition.nextStatus === EventStatus.IN_REVIEW) {
    assertReadyForReview(event);
  }

  if (transition.nextStatus === EventStatus.PUBLISHED) {
    await assertReadyForPublish(event);

    const blockingUserBan = await findBlockingUserBanForOrganization(
      event.orgId,
      session.user.id,
    );
    if (blockingUserBan) {
      throw new EventDomainError(
        403,
        "INVALID_TRANSITION",
        "Your account is currently restricted from publishing events for this organization.",
      );
    }

    const organizationBan = await findGlobalOrganizationBan(event.orgId);
    if (organizationBan) {
      throw new EventDomainError(
        403,
        "INVALID_TRANSITION",
        "Your organization is currently restricted from publishing events.",
      );
    }
  }

  if (requiresVerifiedOrganization(transition.nextStatus)) {
    await requireVerifiedOrganizationGuard(
      context,
      session.user.id,
      "event.lifecycle.transition",
      "Event",
      eventId,
    );
  }

  const updated = await prisma.event.update({
    where: {
      id: eventId,
    },
    data: {
      status: transition.nextStatus,
      version: {
        increment: 1,
      },
    },
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "event.lifecycle.transitioned",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Event",
    targetId: eventId,
    reason: transition.reason,
    oldValue: {
      status: event.status,
      version: event.version,
    },
    newValue: {
      status: updated.status,
      version: updated.version,
    },
  });

  if (
    updated.status === EventStatus.CANCELLED ||
    updated.status === EventStatus.POSTPONED
  ) {
    const attendeeRows = await prisma.ticket.findMany({
      where: {
        eventId,
        status: {
          in: [TicketStatus.VALID, TicketStatus.USED],
        },
      },
      distinct: ["attendeeId"],
      select: {
        attendeeId: true,
      },
      take: 20_000,
    });

    if (attendeeRows.length > 0) {
      void enqueueSystemNotification({
        eventId,
        orgId: event.orgId,
        userIds: attendeeRows.map((entry) => entry.attendeeId),
        type: NotificationType.EVENT_STATUS_CHANGED,
        subject: `Event update: ${event.title}`,
        content: `This event status changed from ${event.status} to ${updated.status}.`,
        idempotencyKeyBase: `txn:event-status:${eventId}:${updated.version}`,
        metadata: {
          eventTitle: event.title,
          previousStatus: event.status,
          nextStatus: updated.status,
          reason: transition.reason,
          startAt: event.startAt.toISOString(),
          timezone: event.timezone,
          eventUrl: `${env.NEXT_PUBLIC_APP_URL}/events/${eventId}`,
        },
        maxAttempts: 6,
      }).catch((error) => {
        console.warn("Failed to enqueue event status notifications", {
          eventId,
          status: updated.status,
          error: error instanceof Error ? error.message : "unknown",
        });
      });
    }
  }

  return updated;
}

export async function duplicateEventAsDraft(
  eventId: string,
  mode: EventDuplicateMode,
) {
  const sourceEvent = await prisma.event.findUnique({
    where: {
      id: eventId,
    },
    include: {
      ticketClasses: {
        orderBy: {
          createdAt: "asc",
        },
      },
      eventSessions: {
        orderBy: {
          startAt: "asc",
        },
      },
      gates: {
        orderBy: {
          createdAt: "asc",
        },
      },
    },
  });

  if (!sourceEvent) {
    throw new EventDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  const { session } = await requireEventAccess(
    eventId,
    "event.manage",
    "event.duplicate",
  );

  const duplicated = await prisma.$transaction(async (tx) => {
    const cloned = await tx.event.create({
      data: {
        orgId: sourceEvent.orgId,
        title: `${sourceEvent.title} (Copy)`,
        category: sourceEvent.category,
        description: sourceEvent.description,
        coverImageUrl: sourceEvent.coverImageUrl,
        galleryImages: sourceEvent.galleryImages ?? undefined,
        venueMode: sourceEvent.venueMode,
        registrationType: sourceEvent.registrationType,
        venueName: sourceEvent.venueName,
        venueAddress: sourceEvent.venueAddress,
        virtualMeetingUrl: sourceEvent.virtualMeetingUrl,
        totalCapacity: sourceEvent.totalCapacity,
        waitlistEnabled: sourceEvent.waitlistEnabled,
        slug: null,
        brandingTheme: sourceEvent.brandingTheme,
        brandingLogoUrl: sourceEvent.brandingLogoUrl,
        brandingPrimaryColor: sourceEvent.brandingPrimaryColor,
        brandingAccentColor: sourceEvent.brandingAccentColor,
        registrationFormConfig: sourceEvent.registrationFormConfig ?? undefined,
        venueLayout: sourceEvent.venueLayout ?? undefined,
        confirmationEmailTemplate: sourceEvent.confirmationEmailTemplate,
        reminderEmailTemplate: sourceEvent.reminderEmailTemplate,
        reminderLeadHours: sourceEvent.reminderLeadHours,
        organizerAnnouncementTemplate: sourceEvent.organizerAnnouncementTemplate,
        shareMessage: sourceEvent.shareMessage,
        referralEnabled: sourceEvent.referralEnabled,
        referralDefaultCode: sourceEvent.referralDefaultCode,
        campaignTrackingEnabled: sourceEvent.campaignTrackingEnabled,
        ticketSalesPaused: false,
        status: EventStatus.DRAFT,
        visibility: sourceEvent.visibility,
        startAt: sourceEvent.startAt,
        endAt: sourceEvent.endAt,
        timezone: sourceEvent.timezone,
        publishAt: null,
        version: 1,
        createdBy: session.user.id,
      },
    });

    await tx.roleBinding.upsert({
      where: {
        userId_role_scopeType_scopeId: {
          userId: session.user.id,
          role: Role.ORGANIZER,
          scopeType: ScopeType.EVENT,
          scopeId: cloned.id,
        },
      },
      update: {
        permissions: ROLE_DEFAULT_PERMISSIONS[Role.ORGANIZER],
        organizationId: sourceEvent.orgId,
        eventId: cloned.id,
      },
      create: {
        userId: session.user.id,
        role: Role.ORGANIZER,
        scopeType: ScopeType.EVENT,
        scopeId: cloned.id,
        permissions: ROLE_DEFAULT_PERMISSIONS[Role.ORGANIZER],
        organizationId: sourceEvent.orgId,
        eventId: cloned.id,
      },
    });

    if (mode !== "STRUCTURE_ONLY" && sourceEvent.eventSessions.length > 0) {
      await tx.eventSession.createMany({
        data: sourceEvent.eventSessions.map((eventSession) => ({
          eventId: cloned.id,
          title: eventSession.title,
          startAt: eventSession.startAt,
          endAt: eventSession.endAt,
          room: eventSession.room,
          capacity: eventSession.capacity,
          waitlistEnabled: eventSession.waitlistEnabled,
          status: eventSession.status,
        })),
      });
    }

    if (mode !== "STRUCTURE_ONLY" && sourceEvent.gates.length > 0) {
      await tx.gate.createMany({
        data: sourceEvent.gates.map((gate) => ({
          eventId: cloned.id,
          name: gate.name,
          code: gate.code,
        })),
      });
    }

    if (mode !== "STRUCTURE_ONLY" && sourceEvent.ticketClasses.length > 0) {
      await tx.ticketClass.createMany({
        data: sourceEvent.ticketClasses.map((ticketClass) => ({
          eventId: cloned.id,
          name: ticketClass.name,
          type: ticketClass.type,
          price: ticketClass.price,
          currency: ticketClass.currency,
          salesStartAt: ticketClass.salesStartAt,
          salesEndAt: ticketClass.salesEndAt,
          capacity: ticketClass.capacity,
          perOrderLimit: ticketClass.perOrderLimit,
          hidden: ticketClass.hidden,
          releaseStrategy: ticketClass.releaseStrategy,
          unlockCode: ticketClass.unlockCode,
          dynamicPricingConfig: ticketClass.dynamicPricingConfig ?? undefined,
          bulkPricingConfig: ticketClass.bulkPricingConfig ?? undefined,
        })),
      });
    }

    return cloned;
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "event.duplicated",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Event",
    targetId: duplicated.id,
    newValue: {
      sourceEventId: eventId,
      mode,
      duplicatedEventId: duplicated.id,
    },
  });

  return duplicated;
}

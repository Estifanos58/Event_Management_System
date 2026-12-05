import {
  EventStatus,
  EventVisibility,
  Prisma,
  RegistrationType,
  Role,
  ScopeType,
  TicketReleaseStrategy,
  TicketType,
  VenueMode,
  type Event,
} from "@prisma/client";
import {
  getServerSessionOrNull,
  resolveActiveContext,
  type BetterSession,
} from "@/core/auth/session";
import { prisma } from "@/core/db/prisma";
import { resolveSafeTimezone } from "@/core/time/timezone";
import { EventDomainError } from "@/domains/events/errors";
import { assertScheduleWindow } from "@/domains/events/schemas";
import type { EventListItem } from "@/domains/events/types";
import {
  AuthorizationError,
  createAccessContext,
  requirePermission,
} from "@/domains/identity/guards";

export type ActiveSession = NonNullable<BetterSession>;

export type EventDetailRecord = {
  id: string;
  orgId: string;
  title: string;
  category: string | null;
  description: string | null;
  coverImageUrl: string | null;
  galleryImages: Prisma.JsonValue | null;
  venueMode: VenueMode;
  registrationType: RegistrationType;
  venueName: string | null;
  venueAddress: string | null;
  virtualMeetingUrl: string | null;
  totalCapacity: number | null;
  waitlistEnabled: boolean;
  slug: string | null;
  brandingTheme: string | null;
  brandingLogoUrl: string | null;
  brandingPrimaryColor: string | null;
  brandingAccentColor: string | null;
  registrationFormConfig: Prisma.JsonValue | null;
  venueLayout: Prisma.JsonValue | null;
  confirmationEmailTemplate: string | null;
  reminderEmailTemplate: string | null;
  reminderLeadHours: number | null;
  organizerAnnouncementTemplate: string | null;
  shareMessage: string | null;
  referralEnabled: boolean;
  referralDefaultCode: string | null;
  campaignTrackingEnabled: boolean;
  ticketSalesPaused: boolean;
  status: EventStatus;
  visibility: EventVisibility;
  startAt: Date;
  endAt: Date;
  timezone: string;
  version: number;
  publishAt: Date | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  ticketClasses: {
    id: string;
    name: string;
    type: TicketType;
    price: number;
    currency: string;
    salesStartAt: Date;
    salesEndAt: Date;
    capacity: number;
    perOrderLimit: number;
    hidden: boolean;
    releaseStrategy: TicketReleaseStrategy;
    unlockCode: string | null;
    dynamicPricingConfig: Prisma.JsonValue | null;
    bulkPricingConfig: Prisma.JsonValue | null;
  }[];
  eventSessions: {
    id: string;
    title: string;
    startAt: Date;
    endAt: Date;
    room: string | null;
    capacity: number;
    waitlistEnabled: boolean;
    status: string;
  }[];
  gates: {
    id: string;
    name: string;
    code: string | null;
    createdAt: Date;
    ticketClassAccesses: {
      id: string;
      ticketClassId: string;
      ticketClass: {
        id: string;
        name: string;
      };
    }[];
    staffAssignments: {
      id: string;
      userId: string;
      assignmentRole: string | null;
      createdAt: Date;
      user: {
        id: string;
        name: string;
        email: string;
      };
    }[];
  }[];
  staffBindings: {
    id: string;
    userId: string;
    user: {
      id: string;
      name: string;
      email: string;
    };
  }[];
};

export type EventsOverviewSnapshot = {
  session: ActiveSession;
  activeContext: {
    type: ScopeType;
    id: string;
  };
  canReadEvents: boolean;
  canManageEvents: boolean;
  events: EventListItem[];
};

export type EventDetailSnapshot = {
  session: ActiveSession;
  event: EventDetailRecord;
  canManageEvent: boolean;
  transitions: EventStatus[];
};

const REDACTED_STAFF_EMAIL = "redacted@example.invalid";

export function redactEventStaffPii(event: EventDetailRecord): EventDetailRecord {
  return {
    ...event,
    gates: event.gates.map((gate) => ({
      ...gate,
      staffAssignments: gate.staffAssignments.map((assignment) => ({
        ...assignment,
        user: {
          ...assignment.user,
          email: REDACTED_STAFF_EMAIL,
        },
      })),
    })),
    staffBindings: event.staffBindings.map((binding) => ({
      ...binding,
      user: {
        ...binding.user,
        email: REDACTED_STAFF_EMAIL,
      },
    })),
  };
}

export async function requireAuthenticatedSession(): Promise<ActiveSession> {
  const session = await getServerSessionOrNull();

  if (!session) {
    throw new AuthorizationError(401, "Authentication is required.");
  }

  return session;
}

export async function requireOrganizationAuthoringContext(action: string) {
  const session = await requireAuthenticatedSession();
  const activeContext = resolveActiveContext(session, session.user.id);

  if (!activeContext || activeContext.type !== ScopeType.ORGANIZATION) {
    throw new EventDomainError(
      400,
      "INVALID_CONTEXT",
      "Switch to an organization context before authoring events.",
    );
  }

  await requirePermission({
    context: activeContext,
    permission: "event.manage",
    action,
    targetType: "Event",
    targetId: `org:${activeContext.id}`,
  });

  return {
    session,
    context: activeContext,
  };
}

export async function getEventTimezone(eventId: string): Promise<string> {
  const event = await prisma.event.findUnique({
    where: {
      id: eventId,
    },
    select: {
      timezone: true,
    },
  });

  if (!event) {
    throw new EventDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  return resolveSafeTimezone(event.timezone);
}

export async function loadEventOrThrow(eventId: string): Promise<EventDetailRecord> {
  const event = await prisma.event.findUnique({
    where: {
      id: eventId,
    },
    select: {
      id: true,
      orgId: true,
      title: true,
      category: true,
      description: true,
      coverImageUrl: true,
      galleryImages: true,
      venueMode: true,
      registrationType: true,
      venueName: true,
      venueAddress: true,
      virtualMeetingUrl: true,
      totalCapacity: true,
      waitlistEnabled: true,
      slug: true,
      brandingTheme: true,
      brandingLogoUrl: true,
      brandingPrimaryColor: true,
      brandingAccentColor: true,
      registrationFormConfig: true,
      venueLayout: true,
      confirmationEmailTemplate: true,
      reminderEmailTemplate: true,
      reminderLeadHours: true,
      organizerAnnouncementTemplate: true,
      shareMessage: true,
      referralEnabled: true,
      referralDefaultCode: true,
      campaignTrackingEnabled: true,
      ticketSalesPaused: true,
      status: true,
      visibility: true,
      startAt: true,
      endAt: true,
      timezone: true,
      version: true,
      publishAt: true,
      createdBy: true,
      createdAt: true,
      updatedAt: true,
      ticketClasses: {
        orderBy: {
          createdAt: "asc",
        },
        select: {
          id: true,
          name: true,
          type: true,
          price: true,
          currency: true,
          salesStartAt: true,
          salesEndAt: true,
          capacity: true,
          perOrderLimit: true,
          hidden: true,
          releaseStrategy: true,
          unlockCode: true,
          dynamicPricingConfig: true,
          bulkPricingConfig: true,
        },
      },
      eventSessions: {
        orderBy: {
          startAt: "asc",
        },
        select: {
          id: true,
          title: true,
          startAt: true,
          endAt: true,
          room: true,
          capacity: true,
          waitlistEnabled: true,
          status: true,
        },
      },
      gates: {
        orderBy: {
          createdAt: "asc",
        },
        select: {
          id: true,
          name: true,
          code: true,
          createdAt: true,
          ticketClassAccesses: {
            orderBy: {
              createdAt: "asc",
            },
            select: {
              id: true,
              ticketClassId: true,
              ticketClass: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
          staffAssignments: {
            orderBy: {
              createdAt: "asc",
            },
            select: {
              id: true,
              userId: true,
              assignmentRole: true,
              createdAt: true,
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
            },
          },
        },
      },
      roleBindings: {
        where: {
          role: Role.STAFF,
        },
        orderBy: {
          createdAt: "asc",
        },
        select: {
          id: true,
          userId: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      },
    },
  });

  if (!event) {
    throw new EventDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  const { roleBindings, ticketClasses, ...rest } = event;

  return {
    ...rest,
    ticketClasses: ticketClasses.map((ticketClass) => ({
      ...ticketClass,
      price: Number(ticketClass.price),
    })),
    staffBindings: roleBindings,
  };
}

export async function requireEventAccess(
  eventId: string,
  permission: "event.read" | "event.manage",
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

export function assertEditableStatus(status: EventStatus) {
  if (status === EventStatus.CANCELLED || status === EventStatus.ARCHIVED) {
    throw new EventDomainError(
      409,
      "INVALID_TRANSITION",
      "Cancelled or archived events cannot be edited.",
    );
  }
}

export function assertReadyForReview(event: Event) {
  if (!event.title.trim()) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Event title is required before review submission.",
    );
  }

  assertScheduleWindow(event.startAt, event.endAt, event.publishAt ?? undefined);
}

export async function assertReadyForPublish(event: Event) {
  const sessionCount = await prisma.eventSession.count({
    where: {
      eventId: event.id,
    },
  });

  if (sessionCount === 0) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "At least one event session is required before publishing.",
    );
  }

  if (event.publishAt && event.publishAt.getTime() > Date.now()) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Scheduled publish date is in the future. Wait for schedule or clear publish date.",
    );
  }
}

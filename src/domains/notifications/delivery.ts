import crypto from "node:crypto";
import {
  CheckInStatus,
  EventStatus,
  NotificationAttemptStatus,
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationType,
  Prisma,
  ScopeType,
  TicketStatus,
} from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { prisma } from "@/core/db/prisma";
import { env } from "@/core/env";
import { logError } from "@/core/observability/logger";
import { formatDateTimeInTimezone, resolveSafeTimezone } from "@/core/time/timezone";
import { dispatchNotificationChannel } from "@/domains/notifications/adapters";
import { NotificationDomainError } from "@/domains/notifications/errors";
import {
  CHANNEL_DEFAULTS_BY_TYPE,
  DELIVERY_BATCH_SIZE,
  NOTIFICATION_LOCK_LEASE_MS,
  getDispatchProviderFallback,
  getNotificationRetryDelayMs,
  loadEventNotificationContext,
  normalizeOptionalText,
  now,
  parseEnqueueSystemNotificationInput,
  parseEnqueueTransactionalNotificationInput,
  parseSendOrganizerAnnouncementInput,
  renderReminderMessage,
  requireNotificationManagePermission,
  toJsonValue,
  toNotificationPreferencesSnapshot,
} from "@/domains/notifications/schemas";
import type {
  EnqueueNotificationResult,
  EnqueueSystemNotificationInput,
  EnqueueTransactionalNotificationInput,
  NotificationAudienceType,
  NotificationPreferencesSnapshot,
  NotificationsMaintenanceResult,
  SendOrganizerAnnouncementInput,
} from "@/domains/notifications/types";

async function resolveAudienceUserIds(
  eventId: string,
  audienceType: NotificationAudienceType,
  ticketClassId?: string,
) {
  if (audienceType === "ALL_ATTENDEES") {
    const attendees = await prisma.ticket.findMany({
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
    });

    return attendees.map((entry) => entry.attendeeId);
  }

  if (audienceType === "CHECKED_IN_ATTENDEES") {
    const checkedIn = await prisma.checkInEvent.findMany({
      where: {
        eventId,
        status: CheckInStatus.ACCEPTED,
      },
      distinct: ["ticketId"],
      select: {
        ticket: {
          select: {
            attendeeId: true,
          },
        },
      },
    });

    return Array.from(new Set(checkedIn.map((entry) => entry.ticket.attendeeId)));
  }

  if (audienceType === "NOT_CHECKED_IN_ATTENDEES") {
    const [allAttendees, checkedIn] = await Promise.all([
      prisma.ticket.findMany({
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
      }),
      prisma.checkInEvent.findMany({
        where: {
          eventId,
          status: CheckInStatus.ACCEPTED,
        },
        distinct: ["ticketId"],
        select: {
          ticket: {
            select: {
              attendeeId: true,
            },
          },
        },
      }),
    ]);

    const checkedInSet = new Set(
      checkedIn.map((entry) => entry.ticket.attendeeId),
    );

    return allAttendees
      .map((entry) => entry.attendeeId)
      .filter((attendeeId) => !checkedInSet.has(attendeeId));
  }

  const buyers = await prisma.ticket.findMany({
    where: {
      eventId,
      ticketClassId,
      status: {
        in: [TicketStatus.VALID, TicketStatus.USED],
      },
    },
    distinct: ["attendeeId"],
    select: {
      attendeeId: true,
    },
  });

  return buyers.map((entry) => entry.attendeeId);
}

function isChannelAllowedByPreference(
  type: NotificationType,
  channel: NotificationChannel,
  preference: NotificationPreferencesSnapshot,
): { allowed: boolean; reason?: string } {
  if (channel === NotificationChannel.EMAIL) {
    if (!preference.emailEnabled) {
      return { allowed: false, reason: "email_disabled_by_preference" };
    }
    if (!preference.emailConsent) {
      return { allowed: false, reason: "email_consent_not_granted" };
    }
  }

  if (channel === NotificationChannel.SMS) {
    if (!preference.smsEnabled) {
      return { allowed: false, reason: "sms_disabled_by_preference" };
    }
    if (!preference.smsConsent) {
      return { allowed: false, reason: "sms_consent_not_granted" };
    }
  }

  if (channel === NotificationChannel.PUSH) {
    if (!preference.pushEnabled) {
      return { allowed: false, reason: "push_disabled_by_preference" };
    }
    if (!preference.pushConsent) {
      return { allowed: false, reason: "push_consent_not_granted" };
    }
  }

  if (channel === NotificationChannel.IN_APP && !preference.inAppEnabled) {
    return { allowed: false, reason: "in_app_disabled_by_preference" };
  }

  if (
    type === NotificationType.ORGANIZER_ANNOUNCEMENT &&
    channel !== NotificationChannel.IN_APP &&
    !preference.marketingOptIn
  ) {
    return { allowed: false, reason: "marketing_opt_in_required" };
  }

  return { allowed: true };
}

const NOTIFICATION_INSERT_CHUNK_SIZE = 500;
const MAX_REMINDER_HORIZON_HOURS = 168; // 7 days

async function createNotificationDeliveries(input: {
  orgId?: string;
  eventId?: string;
  userIds: string[];
  type: NotificationType;
  subject?: string;
  content: string;
  channels: NotificationChannel[];
  idempotencyKeyBase: string;
  metadata?: unknown;
  scheduledFor?: Date;
  maxAttempts?: number;
  createdBy?: string;
}): Promise<EnqueueNotificationResult> {
  const uniqueUserIds = Array.from(new Set(input.userIds));

  if (!uniqueUserIds.length || !input.channels.length) {
    return { created: 0, deduped: 0 };
  }

  const users = await prisma.user.findMany({
    where: {
      id: {
        in: uniqueUserIds,
      },
    },
    select: {
      id: true,
      email: true,
    },
  });

  if (!users.length) {
    return { created: 0, deduped: 0 };
  }

  const userById = new Map(users.map((user) => [user.id, user]));
  const scheduledAt = input.scheduledFor ?? now();
  const metadataJson = toJsonValue(input.metadata);
  const maxAttempts = input.maxAttempts ?? 6;

  const rows: Prisma.NotificationDeliveryCreateManyInput[] = [];

  for (const userId of uniqueUserIds) {
    const user = userById.get(userId);
    if (!user) {
      continue;
    }

    for (const channel of input.channels) {
      rows.push({
        orgId: input.orgId,
        eventId: input.eventId,
        userId,
        type: input.type,
        channel,
        subject: input.subject,
        content: input.content,
        recipientAddress:
          channel === NotificationChannel.EMAIL ? user.email : undefined,
        metadata: metadataJson,
        scheduledFor: scheduledAt,
        nextAttemptAt: scheduledAt,
        maxAttempts,
        idempotencyKey: `${input.idempotencyKeyBase}:${userId}:${channel}`,
        createdBy: input.createdBy,
      });
    }
  }

  let created = 0;

  for (let i = 0; i < rows.length; i += NOTIFICATION_INSERT_CHUNK_SIZE) {
    const chunk = rows.slice(i, i + NOTIFICATION_INSERT_CHUNK_SIZE);
    const batch = await prisma.notificationDelivery.createMany({
      data: chunk,
      skipDuplicates: true,
    });
    created += batch.count;
  }

  const deduped = Math.max(0, rows.length - created);
  return { created, deduped };
}

async function queueEventReminderNotifications(eventId?: string) {
  const currentTime = now();
  const horizonEnd = new Date(
    currentTime.getTime() + MAX_REMINDER_HORIZON_HOURS * 60 * 60 * 1_000,
  );

  const dueEvents = await prisma.event.findMany({
    where: {
      ...(eventId ? { id: eventId } : {}),
      status: {
        in: [EventStatus.PUBLISHED, EventStatus.LIVE],
      },
      startAt: {
        gt: currentTime,
        ...(eventId ? {} : { lte: horizonEnd }),
      },
      reminderLeadHours: {
        not: null,
      },
    },
    select: {
      id: true,
      orgId: true,
      title: true,
      startAt: true,
      timezone: true,
      reminderLeadHours: true,
      reminderEmailTemplate: true,
    },
    take: eventId ? 1 : 100,
  });

  if (!dueEvents.length) {
    return 0;
  }

  let queued = 0;
  const reminderChannels = CHANNEL_DEFAULTS_BY_TYPE[NotificationType.EVENT_REMINDER];

  for (const event of dueEvents) {
    const leadHours = event.reminderLeadHours ?? 24;
    const msUntilStart = event.startAt.getTime() - currentTime.getTime();
    const leadWindowMs = leadHours * 60 * 60 * 1000;

    if (msUntilStart > leadWindowMs) {
      continue;
    }

    const attendees = await prisma.ticket.findMany({
      where: {
        eventId: event.id,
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

    if (!attendees.length) {
      continue;
    }

    const idempotencyKeyBase = `txn:reminder:${event.id}:${leadHours}`;
    const attendeeIds = attendees.map((entry) => entry.attendeeId);

    // Filter out users who already have all reminder channels queued for this event & lead window
    const existingReminders = await prisma.notificationDelivery.findMany({
      where: {
        eventId: event.id,
        type: NotificationType.EVENT_REMINDER,
        idempotencyKey: {
          startsWith: `${idempotencyKeyBase}:`,
        },
        userId: {
          in: attendeeIds,
        },
      },
      select: {
        userId: true,
        channel: true,
      },
    });

    const existingChannelCountByUser = new Map<string, number>();
    for (const existing of existingReminders) {
      existingChannelCountByUser.set(
        existing.userId,
        (existingChannelCountByUser.get(existing.userId) ?? 0) + 1,
      );
    }

    const missingUserIds = attendeeIds.filter(
      (userId) => (existingChannelCountByUser.get(userId) ?? 0) < reminderChannels.length,
    );

    if (!missingUserIds.length) {
      continue;
    }

    const result = await createNotificationDeliveries({
      orgId: event.orgId,
      eventId: event.id,
      userIds: missingUserIds,
      type: NotificationType.EVENT_REMINDER,
      subject: `Reminder: ${event.title} starts soon`,
      content: renderReminderMessage({
        eventTitle: event.title,
        startAt: event.startAt,
        timezone: event.timezone,
        template: event.reminderEmailTemplate,
      }),
      channels: reminderChannels,
      idempotencyKeyBase,
      metadata: {
        eventId: event.id,
        leadHours,
      },
      maxAttempts: 6,
    });

    queued += result.created;
  }

  return queued;
}

export async function processNotificationDelivery(delivery: {
  id: string;
  type: NotificationType;
  channel: NotificationChannel;
  status: NotificationDeliveryStatus;
  subject: string | null;
  content: string;
  recipientAddress: string | null;
  metadata: Prisma.JsonValue;
  attemptCount: number;
  maxAttempts: number;
  userId: string;
  recipient: {
    id: string;
    email: string;
  };
}) {
  const preference = await prisma.notificationPreference.findUnique({
    where: {
      userId: delivery.userId,
    },
  });

  const preferenceSnapshot = toNotificationPreferencesSnapshot({
    userId: delivery.userId,
    emailEnabled: preference?.emailEnabled,
    smsEnabled: preference?.smsEnabled,
    pushEnabled: preference?.pushEnabled,
    inAppEnabled: preference?.inAppEnabled,
    emailConsent: preference?.emailConsent,
    smsConsent: preference?.smsConsent,
    pushConsent: preference?.pushConsent,
    marketingOptIn: preference?.marketingOptIn,
    updatedAt: preference?.updatedAt,
  });

  const channelGate = isChannelAllowedByPreference(
    delivery.type,
    delivery.channel,
    preferenceSnapshot,
  );

  const nextAttemptNumber = delivery.attemptCount + 1;

  if (!channelGate.allowed) {
    await prisma.$transaction(async (tx) => {
      await tx.notificationDeliveryAttempt.create({
        data: {
          notificationId: delivery.id,
          attemptNumber: nextAttemptNumber,
          status: NotificationAttemptStatus.SKIPPED,
          provider: "PREFERENCE_GATE",
          responseCode: "DELIVERY_SKIPPED",
          responseMessage: channelGate.reason,
        },
      });

      await tx.notificationDelivery.update({
        where: {
          id: delivery.id,
        },
        data: {
          status: NotificationDeliveryStatus.CANCELLED,
          attemptCount: nextAttemptNumber,
          failureReason: channelGate.reason,
          failedAt: now(),
          nextAttemptAt: now(),
          lockedAt: null,
          lockedBy: null,
        },
      });
    });

    return "cancelled" as const;
  }

  let dispatchResult: Awaited<ReturnType<typeof dispatchNotificationChannel>>;

  try {
    dispatchResult = await dispatchNotificationChannel(delivery.channel, {
      type: delivery.type,
      subject: delivery.subject ?? undefined,
      content: delivery.content,
      metadata: delivery.metadata,
      recipientAddress: delivery.recipientAddress ?? undefined,
      user: delivery.recipient,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";

    logError("notifications.delivery.dispatch_failed", {
      deliveryId: delivery.id,
      channel: delivery.channel,
      type: delivery.type,
      message,
    });

    dispatchResult = {
      success: false,
      provider: getDispatchProviderFallback(delivery.channel),
      responseCode: "DELIVERY_DISPATCH_EXCEPTION",
      responseMessage: message,
    };
  }

  if (dispatchResult.success) {
    await prisma.$transaction(async (tx) => {
      await tx.notificationDeliveryAttempt.create({
        data: {
          notificationId: delivery.id,
          attemptNumber: nextAttemptNumber,
          status: NotificationAttemptStatus.SENT,
          provider: dispatchResult.provider,
          responseCode: dispatchResult.responseCode,
          responseMessage: dispatchResult.responseMessage,
        },
      });

      await tx.notificationDelivery.update({
        where: {
          id: delivery.id,
        },
        data: {
          status: NotificationDeliveryStatus.SENT,
          recipientAddress:
            dispatchResult.resolvedRecipientAddress ??
            delivery.recipientAddress ??
            (delivery.channel === NotificationChannel.EMAIL
              ? delivery.recipient.email
              : undefined),
          attemptCount: nextAttemptNumber,
          sentAt: now(),
          failureReason: null,
          failedAt: null,
          nextAttemptAt: now(),
          lockedAt: null,
          lockedBy: null,
        },
      });
    });

    return "sent" as const;
  }

  const shouldDeadLetter = nextAttemptNumber >= delivery.maxAttempts;
  const failureReason =
    normalizeOptionalText(dispatchResult.responseMessage) ?? "delivery_failed";

  await prisma.$transaction(async (tx) => {
    await tx.notificationDeliveryAttempt.create({
      data: {
        notificationId: delivery.id,
        attemptNumber: nextAttemptNumber,
        status: NotificationAttemptStatus.FAILED,
        provider: dispatchResult.provider,
        responseCode: dispatchResult.responseCode,
        responseMessage: dispatchResult.responseMessage,
      },
    });

    await tx.notificationDelivery.update({
      where: {
        id: delivery.id,
      },
      data: {
        status: shouldDeadLetter
          ? NotificationDeliveryStatus.DEAD_LETTER
          : NotificationDeliveryStatus.PENDING,
        attemptCount: nextAttemptNumber,
        failureReason,
        failedAt: shouldDeadLetter ? now() : null,
        nextAttemptAt: shouldDeadLetter
          ? now()
          : new Date(Date.now() + getNotificationRetryDelayMs(nextAttemptNumber)),
        lockedAt: null,
        lockedBy: null,
      },
    });
  });

  return shouldDeadLetter ? ("dead_lettered" as const) : ("retried" as const);
}

export async function enqueueTransactionalNotification(
  eventId: string,
  input: EnqueueTransactionalNotificationInput,
) {
  const parsedInput = parseEnqueueTransactionalNotificationInput(input);
  const authz = await requireNotificationManagePermission(
    eventId,
    "notifications.transactional.enqueue",
  );
  const event = await loadEventNotificationContext(eventId);

  const targetUser = await prisma.user.findUnique({
    where: {
      id: parsedInput.userId,
    },
    select: {
      id: true,
    },
  });

  if (!targetUser) {
    throw new NotificationDomainError(
      422,
      "UNPROCESSABLE_NOTIFICATION",
      "Target user does not exist.",
    );
  }

  const result = await createNotificationDeliveries({
    orgId: event.orgId,
    eventId: event.id,
    userIds: [parsedInput.userId],
    type: parsedInput.type,
    subject: parsedInput.subject,
    content: parsedInput.content,
    channels: parsedInput.channels ?? CHANNEL_DEFAULTS_BY_TYPE[parsedInput.type],
    idempotencyKeyBase:
      parsedInput.idempotencyKey ??
      `txn:${event.id}:${parsedInput.type}:${parsedInput.userId}:${crypto.randomUUID()}`,
    metadata: parsedInput.metadata,
    scheduledFor: parsedInput.scheduledFor,
    maxAttempts: parsedInput.maxAttempts,
    createdBy: authz.session.user.id,
  });

  await writeAuditEvent({
    actorId: authz.session.user.id,
    action: "notifications.transactional.enqueued",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "NotificationDelivery",
    targetId: eventId,
    newValue: {
      type: parsedInput.type,
      userId: parsedInput.userId,
      created: result.created,
      deduped: result.deduped,
      channels: parsedInput.channels ?? CHANNEL_DEFAULTS_BY_TYPE[parsedInput.type],
    },
  });

  return result;
}

export async function enqueueSystemNotification(
  input: EnqueueSystemNotificationInput,
) {
  const parsedInput = parseEnqueueSystemNotificationInput(input);

  return createNotificationDeliveries({
    orgId: parsedInput.orgId,
    eventId: parsedInput.eventId,
    userIds: parsedInput.userIds,
    type: parsedInput.type,
    subject: parsedInput.subject,
    content: parsedInput.content,
    channels:
      parsedInput.channels ?? CHANNEL_DEFAULTS_BY_TYPE[parsedInput.type],
    idempotencyKeyBase: parsedInput.idempotencyKeyBase,
    metadata: parsedInput.metadata,
    scheduledFor: parsedInput.scheduledFor,
    maxAttempts: parsedInput.maxAttempts,
    createdBy: parsedInput.createdBy,
  });
}

export async function sendOrganizerAnnouncement(
  eventId: string,
  input: SendOrganizerAnnouncementInput,
) {
  const parsedInput = parseSendOrganizerAnnouncementInput(input);
  const authz = await requireNotificationManagePermission(
    eventId,
    "notifications.announcement.enqueue",
  );
  const event = await loadEventNotificationContext(eventId);

  const audienceUserIds = await resolveAudienceUserIds(
    eventId,
    parsedInput.audienceType,
    parsedInput.ticketClassId,
  );

  if (!audienceUserIds.length) {
    throw new NotificationDomainError(
      422,
      "NO_RECIPIENTS",
      "No recipients found for the selected audience.",
    );
  }

  const baseContent = parsedInput.content;
  const content = event.organizerAnnouncementTemplate?.includes("{{message}}")
    ? event.organizerAnnouncementTemplate.replaceAll("{{message}}", baseContent)
    : baseContent;
  const metadataOverrides =
    parsedInput.metadata &&
    typeof parsedInput.metadata === "object" &&
    !Array.isArray(parsedInput.metadata)
      ? (parsedInput.metadata as Record<string, unknown>)
      : undefined;

  const result = await createNotificationDeliveries({
    orgId: event.orgId,
    eventId: event.id,
    userIds: audienceUserIds,
    type: NotificationType.ORGANIZER_ANNOUNCEMENT,
    subject: parsedInput.subject ?? `Update from ${event.title}`,
    content,
    channels:
      parsedInput.channels ??
      CHANNEL_DEFAULTS_BY_TYPE[NotificationType.ORGANIZER_ANNOUNCEMENT],
    idempotencyKeyBase:
      parsedInput.idempotencyKey ??
      `announcement:${event.id}:${crypto.randomUUID().replace(/-/g, "")}`,
    metadata: {
      audienceType: parsedInput.audienceType,
      ticketClassId: parsedInput.ticketClassId,
      ...metadataOverrides,
    },
    scheduledFor: parsedInput.scheduledFor,
    maxAttempts: 6,
    createdBy: authz.session.user.id,
  });

  await writeAuditEvent({
    actorId: authz.session.user.id,
    action: "notifications.announcement.enqueued",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "NotificationDelivery",
    targetId: eventId,
    newValue: {
      audienceType: parsedInput.audienceType,
      audienceCount: audienceUserIds.length,
      channels:
        parsedInput.channels ??
        CHANNEL_DEFAULTS_BY_TYPE[NotificationType.ORGANIZER_ANNOUNCEMENT],
      created: result.created,
      deduped: result.deduped,
    },
  });

  return {
    audienceCount: audienceUserIds.length,
    ...result,
  };
}

export async function enqueueOrderConfirmationNotification(orderId: string) {
  const order = await prisma.order.findUnique({
    where: {
      id: orderId,
    },
    select: {
      id: true,
      orgId: true,
      eventId: true,
      buyerUserId: true,
      totalAmount: true,
      currency: true,
      event: {
        select: {
          title: true,
          startAt: true,
          timezone: true,
        },
      },
      tickets: {
        select: {
          id: true,
          qrToken: true,
          ticketClass: {
            select: {
              name: true,
            },
          },
          attendee: {
            select: {
              name: true,
            },
          },
        },
      },
    },
  });

  if (!order) {
    throw new NotificationDomainError(404, "ORDER_NOT_FOUND", "Order not found.");
  }

  const totalAmount = Number(order.totalAmount.toString());
  const eventTimezone = resolveSafeTimezone(order.event.timezone);
  const formattedStartAt = formatDateTimeInTimezone(order.event.startAt, eventTimezone);

  const result = await createNotificationDeliveries({
    orgId: order.orgId,
    eventId: order.eventId,
    userIds: [order.buyerUserId],
    type: NotificationType.ORDER_CONFIRMATION,
    subject: `Order confirmed for ${order.event.title}`,
    content: `Your order ${order.id} is confirmed. Total paid: ${totalAmount.toFixed(2)} ${order.currency}. Event starts on ${formattedStartAt}.`,
    channels: CHANNEL_DEFAULTS_BY_TYPE[NotificationType.ORDER_CONFIRMATION],
    idempotencyKeyBase: `txn:order-confirmation:${order.id}`,
    metadata: {
      orderId: order.id,
      eventId: order.eventId,
      eventTitle: order.event.title,
      eventStartAt: formattedStartAt,
      eventStartAtIso: order.event.startAt.toISOString(),
      eventTimezone,
      totalAmount,
      currency: order.currency,
      manageTicketsUrl: `${env.NEXT_PUBLIC_APP_URL}/attendee/dashboard`,
      tickets: order.tickets.map((ticket) => ({
        id: ticket.id,
        qrToken: ticket.qrToken,
        ticketClassName: ticket.ticketClass.name,
        attendeeName: ticket.attendee.name,
      })),
    },
    maxAttempts: 6,
  });

  return {
    orderId,
    ...result,
  };
}

export async function runNotificationsMaintenance(
  eventId?: string,
  options?: {
    workerId?: string;
    leaseMs?: number;
    includeReminders?: boolean;
  },
): Promise<NotificationsMaintenanceResult> {
  const result: NotificationsMaintenanceResult = {
    queuedReminders: 0,
    processed: 0,
    sent: 0,
    retried: 0,
    failed: 0,
    deadLettered: 0,
    cancelled: 0,
  };

  if (options?.includeReminders ?? true) {
    result.queuedReminders = await queueEventReminderNotifications(eventId);
  }

  const workerId =
    options?.workerId ?? `notif-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
  const leaseMs = options?.leaseMs ?? NOTIFICATION_LOCK_LEASE_MS;
  const currentTime = now();
  const staleLeaseCutoff = new Date(currentTime.getTime() - leaseMs);

  const dueDeliveries = await prisma.notificationDelivery.findMany({
    where: {
      status: NotificationDeliveryStatus.PENDING,
      scheduledFor: {
        lte: currentTime,
      },
      nextAttemptAt: {
        lte: currentTime,
      },
      OR: [
        {
          lockedAt: null,
        },
        {
          lockedAt: {
            lt: staleLeaseCutoff,
          },
        },
      ],
      ...(eventId
        ? {
            eventId,
          }
        : {}),
    },
    orderBy: {
      nextAttemptAt: "asc",
    },
    take: DELIVERY_BATCH_SIZE,
    select: {
      id: true,
      type: true,
      channel: true,
      status: true,
      subject: true,
      content: true,
      recipientAddress: true,
      metadata: true,
      attemptCount: true,
      maxAttempts: true,
      userId: true,
      recipient: {
        select: {
          id: true,
          email: true,
        },
      },
    },
  });

  for (const delivery of dueDeliveries) {
    const claimTime = now();
    const claim = await prisma.notificationDelivery.updateMany({
      where: {
        id: delivery.id,
        status: NotificationDeliveryStatus.PENDING,
        nextAttemptAt: {
          lte: claimTime,
        },
        OR: [
          {
            lockedAt: null,
          },
          {
            lockedAt: {
              lt: staleLeaseCutoff,
            },
          },
        ],
      },
      data: {
        lockedAt: claimTime,
        lockedBy: workerId,
      },
    });

    if (claim.count !== 1) {
      continue;
    }

    try {
      const outcome = await processNotificationDelivery(delivery);
      result.processed += 1;

      if (outcome === "sent") {
        result.sent += 1;
        continue;
      }

      if (outcome === "retried") {
        result.retried += 1;
        result.failed += 1;
        continue;
      }

      if (outcome === "dead_lettered") {
        result.deadLettered += 1;
        result.failed += 1;
        continue;
      }

      result.cancelled += 1;
    } catch (error) {
      result.failed += 1;

      logError("notifications.delivery.process_failed", {
        deliveryId: delivery.id,
        channel: delivery.channel,
        type: delivery.type,
        message: error instanceof Error ? error.message : "unknown",
      });

      const nextAttemptNumber = delivery.attemptCount + 1;
      const shouldDeadLetter = nextAttemptNumber >= delivery.maxAttempts;

      try {
        await prisma.notificationDelivery.updateMany({
          where: {
            id: delivery.id,
            lockedBy: workerId,
          },
          data: {
            status: shouldDeadLetter
              ? NotificationDeliveryStatus.DEAD_LETTER
              : NotificationDeliveryStatus.PENDING,
            attemptCount: nextAttemptNumber,
            failureReason:
              error instanceof Error ? error.message.slice(0, 500) : "worker_crash_recovery",
            failedAt: shouldDeadLetter ? now() : null,
            nextAttemptAt: shouldDeadLetter
              ? now()
              : new Date(Date.now() + getNotificationRetryDelayMs(nextAttemptNumber)),
            lockedAt: null,
            lockedBy: null,
          },
        });
      } catch {
        // Best-effort lock release; stale lease cutoff guarantees eventual recovery
      }
    }
  }

  return result;
}

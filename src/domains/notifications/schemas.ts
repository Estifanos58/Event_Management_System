import {
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationType,
  Prisma,
  ScopeType,
} from "@prisma/client";
import { z } from "zod";
import { getServerSessionOrNull } from "@/core/auth/session";
import { prisma } from "@/core/db/prisma";
import { formatDateTimeInTimezone, resolveSafeTimezone } from "@/core/time/timezone";
import { createAccessContext, requirePermission } from "@/domains/identity/guards";
import { NotificationDomainError } from "@/domains/notifications/errors";
import type {
  EnqueueSystemNotificationInput,
  EnqueueTransactionalNotificationInput,
  ListEventNotificationDeliveriesQuery,
  ListMyNotificationsQuery,
  NotificationAudienceType,
  NotificationDeliveryListItem,
  NotificationPreferencesSnapshot,
  SendOrganizerAnnouncementInput,
  UpdateMyNotificationPreferencesInput,
} from "@/domains/notifications/types";

export const DELIVERY_BATCH_SIZE = 100;
export const MAX_DELIVERY_ATTEMPTS = 12;
export const NOTIFICATION_LOCK_LEASE_MS = 5 * 60 * 1_000;

export const DEFAULT_NOTIFICATION_PREFERENCES = {
  emailEnabled: true,
  smsEnabled: false,
  pushEnabled: true,
  inAppEnabled: true,
  emailConsent: true,
  smsConsent: false,
  pushConsent: true,
  marketingOptIn: false,
} as const;

export const CHANNEL_DEFAULTS_BY_TYPE: Record<NotificationType, NotificationChannel[]> = {
  [NotificationType.ORDER_CONFIRMATION]: [NotificationChannel.EMAIL],
  [NotificationType.EVENT_REMINDER]: [NotificationChannel.EMAIL, NotificationChannel.IN_APP],
  [NotificationType.EVENT_UPDATE]: [
    NotificationChannel.EMAIL,
    NotificationChannel.IN_APP,
    NotificationChannel.PUSH,
  ],
  [NotificationType.ORGANIZER_ANNOUNCEMENT]: [
    NotificationChannel.EMAIL,
    NotificationChannel.IN_APP,
  ],
  [NotificationType.WELCOME]: [NotificationChannel.EMAIL],
  [NotificationType.ORGANIZATION_CREATED]: [NotificationChannel.EMAIL],
  [NotificationType.TICKET_TRANSFER_REQUESTED]: [NotificationChannel.EMAIL],
  [NotificationType.TICKET_TRANSFER_UPDATED]: [NotificationChannel.EMAIL],
  [NotificationType.TICKET_TRANSFER_RECEIVED]: [NotificationChannel.EMAIL],
  [NotificationType.REFUND_COMPLETED]: [NotificationChannel.EMAIL],
  [NotificationType.USER_RESTRICTED]: [NotificationChannel.EMAIL],
  [NotificationType.STAFF_ASSIGNED]: [NotificationChannel.EMAIL],
  [NotificationType.CHECKIN_ACCEPTED]: [NotificationChannel.EMAIL],
  [NotificationType.WAITLIST_PROMOTED]: [NotificationChannel.EMAIL],
  [NotificationType.PAYMENT_FAILED]: [NotificationChannel.EMAIL],
  [NotificationType.EVENT_STATUS_CHANGED]: [NotificationChannel.EMAIL],
};

const organizerAnnouncementAudienceSchema = z.enum([
  "ALL_ATTENDEES",
  "CHECKED_IN_ATTENDEES",
  "NOT_CHECKED_IN_ATTENDEES",
  "TICKET_CLASS_BUYERS",
]);

export const updateMyNotificationPreferencesInputSchema = z
  .object({
    emailEnabled: z.boolean().optional(),
    smsEnabled: z.boolean().optional(),
    pushEnabled: z.boolean().optional(),
    inAppEnabled: z.boolean().optional(),
    emailConsent: z.boolean().optional(),
    smsConsent: z.boolean().optional(),
    pushConsent: z.boolean().optional(),
    marketingOptIn: z.boolean().optional(),
  })
  .strict();

export const enqueueTransactionalNotificationInputSchema = z.object({
  type: z.enum(NotificationType),
  userId: z.string().trim().min(1).max(120),
  subject: z.string().trim().max(240).optional(),
  content: z.string().trim().min(1).max(8_000),
  channels: z.array(z.enum(NotificationChannel)).min(1).max(4).optional(),
  idempotencyKey: z.string().trim().min(8).max(200).optional(),
  scheduledFor: z.string().datetime().optional(),
  metadata: z.unknown().optional(),
  maxAttempts: z.coerce.number().int().min(1).max(MAX_DELIVERY_ATTEMPTS).optional(),
});

export const enqueueSystemNotificationInputSchema = z.object({
  orgId: z.string().trim().min(1).max(120).optional(),
  eventId: z.string().trim().min(1).max(120).optional(),
  userIds: z.array(z.string().trim().min(1).max(120)).min(1).max(20_000),
  type: z.enum(NotificationType),
  subject: z.string().trim().max(240).optional(),
  content: z.string().trim().min(1).max(8_000),
  channels: z.array(z.enum(NotificationChannel)).min(1).max(4).optional(),
  idempotencyKeyBase: z.string().trim().min(8).max(200),
  metadata: z.unknown().optional(),
  scheduledFor: z.union([z.string().datetime(), z.date()]).optional(),
  maxAttempts: z.coerce.number().int().min(1).max(MAX_DELIVERY_ATTEMPTS).optional(),
  createdBy: z.string().trim().min(1).max(120).optional(),
});

export const sendOrganizerAnnouncementInputSchema = z
  .object({
    subject: z.string().trim().max(240).optional(),
    content: z.string().trim().min(1).max(8_000),
    channels: z.array(z.enum(NotificationChannel)).min(1).max(4).optional(),
    audienceType: organizerAnnouncementAudienceSchema,
    ticketClassId: z.string().trim().max(120).optional(),
    idempotencyKey: z.string().trim().min(8).max(200).optional(),
    scheduledFor: z.string().datetime().optional(),
    metadata: z.unknown().optional(),
  })
  .refine(
    (payload) =>
      payload.audienceType !== "TICKET_CLASS_BUYERS" || Boolean(payload.ticketClassId?.trim()),
    {
      message: "ticketClassId is required for TICKET_CLASS_BUYERS audience type.",
      path: ["ticketClassId"],
    },
  );

export const listEventNotificationDeliveriesQuerySchema = z.object({
  type: z.enum(NotificationType).optional(),
  channel: z.enum(NotificationChannel).optional(),
  status: z.enum(NotificationDeliveryStatus).optional(),
  userId: z.string().trim().max(120).optional(),
  take: z.coerce.number().int().min(1).max(200).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional(),
});

export const listMyNotificationsQuerySchema = z.object({
  status: z.enum(NotificationDeliveryStatus).optional(),
  type: z.enum(NotificationType).optional(),
  take: z.coerce.number().int().min(1).max(200).optional(),
});

export function now() {
  return new Date();
}

export function normalizeOptionalText(value?: string) {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

export function toJsonValue(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined) {
    return undefined;
  }

  return value as Prisma.InputJsonValue;
}

export function dedupeChannels(channels: NotificationChannel[]) {
  return Array.from(new Set(channels));
}

export function getNotificationRetryDelayMs(attemptCount: number) {
  const baseSeconds = 45;
  const exponent = Math.max(0, attemptCount - 1);
  const delaySeconds = Math.min(3_600, baseSeconds * 2 ** exponent);
  return delaySeconds * 1_000;
}

export function getDispatchProviderFallback(channel: NotificationChannel) {
  if (channel === NotificationChannel.EMAIL) {
    return "GMAIL_SMTP";
  }

  if (channel === NotificationChannel.SMS) {
    return "UNCONFIGURED_SMS";
  }

  if (channel === NotificationChannel.PUSH) {
    return "UNCONFIGURED_PUSH";
  }

  return "INTERNAL_IN_APP";
}

export function toNotificationPreferencesSnapshot(input: {
  userId: string;
  emailEnabled?: boolean;
  smsEnabled?: boolean;
  pushEnabled?: boolean;
  inAppEnabled?: boolean;
  emailConsent?: boolean;
  smsConsent?: boolean;
  pushConsent?: boolean;
  marketingOptIn?: boolean;
  updatedAt?: Date;
}): NotificationPreferencesSnapshot {
  return {
    userId: input.userId,
    emailEnabled: input.emailEnabled ?? DEFAULT_NOTIFICATION_PREFERENCES.emailEnabled,
    smsEnabled: input.smsEnabled ?? DEFAULT_NOTIFICATION_PREFERENCES.smsEnabled,
    pushEnabled: input.pushEnabled ?? DEFAULT_NOTIFICATION_PREFERENCES.pushEnabled,
    inAppEnabled: input.inAppEnabled ?? DEFAULT_NOTIFICATION_PREFERENCES.inAppEnabled,
    emailConsent: input.emailConsent ?? DEFAULT_NOTIFICATION_PREFERENCES.emailConsent,
    smsConsent: input.smsConsent ?? DEFAULT_NOTIFICATION_PREFERENCES.smsConsent,
    pushConsent: input.pushConsent ?? DEFAULT_NOTIFICATION_PREFERENCES.pushConsent,
    marketingOptIn:
      input.marketingOptIn ?? DEFAULT_NOTIFICATION_PREFERENCES.marketingOptIn,
    updatedAt: (input.updatedAt ?? now()).toISOString(),
  };
}

export function toNotificationDeliveryListItem(delivery: {
  id: string;
  type: NotificationType;
  channel: NotificationChannel;
  status: NotificationDeliveryStatus;
  subject: string | null;
  content: string;
  recipientAddress: string | null;
  scheduledFor: Date;
  nextAttemptAt: Date;
  attemptCount: number;
  maxAttempts: number;
  failureReason: string | null;
  sentAt: Date | null;
  failedAt: Date | null;
  eventId: string | null;
  userId: string;
  createdAt: Date;
}): NotificationDeliveryListItem {
  return {
    id: delivery.id,
    type: delivery.type,
    channel: delivery.channel,
    status: delivery.status,
    subject: delivery.subject ?? undefined,
    content: delivery.content,
    recipientAddress: delivery.recipientAddress ?? undefined,
    scheduledFor: delivery.scheduledFor.toISOString(),
    nextAttemptAt: delivery.nextAttemptAt.toISOString(),
    attemptCount: delivery.attemptCount,
    maxAttempts: delivery.maxAttempts,
    failureReason: delivery.failureReason ?? undefined,
    sentAt: delivery.sentAt?.toISOString(),
    failedAt: delivery.failedAt?.toISOString(),
    eventId: delivery.eventId ?? undefined,
    userId: delivery.userId,
    createdAt: delivery.createdAt.toISOString(),
  };
}

export function parseUpdateMyNotificationPreferencesInput(
  input: UpdateMyNotificationPreferencesInput,
) {
  return updateMyNotificationPreferencesInputSchema.parse(input);
}

export function parseEnqueueTransactionalNotificationInput(
  input: EnqueueTransactionalNotificationInput,
) {
  const parsed = enqueueTransactionalNotificationInputSchema.parse(input);

  return {
    type: parsed.type,
    userId: parsed.userId,
    subject: normalizeOptionalText(parsed.subject),
    content: parsed.content,
    channels: parsed.channels ? dedupeChannels(parsed.channels) : undefined,
    idempotencyKey: normalizeOptionalText(parsed.idempotencyKey),
    scheduledFor: parsed.scheduledFor ? new Date(parsed.scheduledFor) : undefined,
    metadata: parsed.metadata,
    maxAttempts: parsed.maxAttempts ?? 6,
  };
}

export function parseEnqueueSystemNotificationInput(input: EnqueueSystemNotificationInput) {
  const parsed = enqueueSystemNotificationInputSchema.parse(input);

  return {
    orgId: normalizeOptionalText(parsed.orgId),
    eventId: normalizeOptionalText(parsed.eventId),
    userIds: Array.from(new Set(parsed.userIds)),
    type: parsed.type,
    subject: normalizeOptionalText(parsed.subject),
    content: parsed.content,
    channels: parsed.channels ? dedupeChannels(parsed.channels) : undefined,
    idempotencyKeyBase: parsed.idempotencyKeyBase,
    metadata: parsed.metadata,
    scheduledFor:
      typeof parsed.scheduledFor === "string"
        ? new Date(parsed.scheduledFor)
        : parsed.scheduledFor,
    maxAttempts: parsed.maxAttempts,
    createdBy: normalizeOptionalText(parsed.createdBy),
  };
}

export function parseSendOrganizerAnnouncementInput(input: SendOrganizerAnnouncementInput) {
  const parsed = sendOrganizerAnnouncementInputSchema.parse(input);

  return {
    subject: normalizeOptionalText(parsed.subject),
    content: parsed.content,
    channels: parsed.channels ? dedupeChannels(parsed.channels) : undefined,
    audienceType: parsed.audienceType as NotificationAudienceType,
    ticketClassId: normalizeOptionalText(parsed.ticketClassId),
    idempotencyKey: normalizeOptionalText(parsed.idempotencyKey),
    scheduledFor: parsed.scheduledFor ? new Date(parsed.scheduledFor) : undefined,
    metadata: parsed.metadata,
  };
}

export function parseListEventNotificationDeliveriesQuery(
  input: ListEventNotificationDeliveriesQuery,
) {
  const parsed = listEventNotificationDeliveriesQuerySchema.parse(input);

  const resolvedPageSize = parsed.pageSize ?? parsed.take ?? 100;
  const resolvedPage = parsed.page ?? 1;

  return {
    type: parsed.type,
    channel: parsed.channel,
    status: parsed.status,
    userId: normalizeOptionalText(parsed.userId),
    page: resolvedPage,
    pageSize: resolvedPageSize,
  };
}

export function parseListMyNotificationsQuery(input: ListMyNotificationsQuery) {
  const parsed = listMyNotificationsQuerySchema.parse(input);

  return {
    status: parsed.status,
    type: parsed.type,
    take: parsed.take ?? 100,
  };
}

export async function requireAuthenticatedSession() {
  const session = await getServerSessionOrNull();

  if (!session) {
    throw new NotificationDomainError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  return session;
}

export async function requireNotificationReadPermission(eventId: string, action: string) {
  return requirePermission({
    context: createAccessContext(ScopeType.EVENT, eventId),
    permission: "event.read",
    action,
    targetType: "Event",
    targetId: eventId,
  });
}

export async function requireNotificationManagePermission(eventId: string, action: string) {
  return requirePermission({
    context: createAccessContext(ScopeType.EVENT, eventId),
    permission: "event.manage",
    action,
    targetType: "Event",
    targetId: eventId,
  });
}

export async function loadEventNotificationContext(eventId: string) {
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
      timezone: true,
      reminderLeadHours: true,
      reminderEmailTemplate: true,
      organizerAnnouncementTemplate: true,
    },
  });

  if (!event) {
    throw new NotificationDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  return event;
}

export function renderReminderMessage(input: {
  eventTitle: string;
  startAt: Date;
  timezone: string;
  template?: string | null;
}) {
  const safeTimezone = resolveSafeTimezone(input.timezone);
  const formattedStartAt = formatDateTimeInTimezone(input.startAt, safeTimezone);
  const baseMessage = `Reminder: ${input.eventTitle} starts on ${formattedStartAt}.`;

  if (!input.template) {
    return baseMessage;
  }

  return input.template
    .replaceAll("{{eventTitle}}", input.eventTitle)
    .replaceAll("{{startAt}}", formattedStartAt)
    .replaceAll("{{timezone}}", safeTimezone)
    .replaceAll("{{message}}", baseMessage);
}

export function isNotificationLeaseClaimable(
  delivery: {
    status: NotificationDeliveryStatus;
    lockedAt: Date | null;
    nextAttemptAt: Date;
  },
  nowDate = now(),
  leaseMs = NOTIFICATION_LOCK_LEASE_MS,
) {
  if (delivery.status !== NotificationDeliveryStatus.PENDING) {
    return false;
  }

  if (delivery.nextAttemptAt.getTime() > nowDate.getTime()) {
    return false;
  }

  if (!delivery.lockedAt) {
    return true;
  }

  return nowDate.getTime() - delivery.lockedAt.getTime() > leaseMs;
}

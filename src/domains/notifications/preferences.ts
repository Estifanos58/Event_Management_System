import { ScopeType } from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { prisma } from "@/core/db/prisma";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  loadEventNotificationContext,
  parseListEventNotificationDeliveriesQuery,
  parseListMyNotificationsQuery,
  parseUpdateMyNotificationPreferencesInput,
  requireAuthenticatedSession,
  requireNotificationReadPermission,
  toNotificationDeliveryListItem,
  toNotificationPreferencesSnapshot,
} from "@/domains/notifications/schemas";
import type {
  ListEventNotificationDeliveriesQuery,
  ListMyNotificationsQuery,
  PagedNotificationDeliveryList,
  UpdateMyNotificationPreferencesInput,
} from "@/domains/notifications/types";

export async function getMyNotificationPreferences() {
  const session = await requireAuthenticatedSession();

  const preference = await prisma.notificationPreference.findUnique({
    where: {
      userId: session.user.id,
    },
  });

  return toNotificationPreferencesSnapshot({
    userId: session.user.id,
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
}

export async function updateMyNotificationPreferences(
  input: UpdateMyNotificationPreferencesInput,
) {
  const session = await requireAuthenticatedSession();
  const parsed = parseUpdateMyNotificationPreferencesInput(input);

  const updated = await prisma.notificationPreference.upsert({
    where: {
      userId: session.user.id,
    },
    create: {
      userId: session.user.id,
      emailEnabled: parsed.emailEnabled ?? DEFAULT_NOTIFICATION_PREFERENCES.emailEnabled,
      smsEnabled: parsed.smsEnabled ?? DEFAULT_NOTIFICATION_PREFERENCES.smsEnabled,
      pushEnabled: parsed.pushEnabled ?? DEFAULT_NOTIFICATION_PREFERENCES.pushEnabled,
      inAppEnabled: parsed.inAppEnabled ?? DEFAULT_NOTIFICATION_PREFERENCES.inAppEnabled,
      emailConsent: parsed.emailConsent ?? DEFAULT_NOTIFICATION_PREFERENCES.emailConsent,
      smsConsent: parsed.smsConsent ?? DEFAULT_NOTIFICATION_PREFERENCES.smsConsent,
      pushConsent: parsed.pushConsent ?? DEFAULT_NOTIFICATION_PREFERENCES.pushConsent,
      marketingOptIn:
        parsed.marketingOptIn ?? DEFAULT_NOTIFICATION_PREFERENCES.marketingOptIn,
    },
    update: {
      ...parsed,
    },
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "notifications.preferences.updated",
    scopeType: ScopeType.PERSONAL,
    scopeId: session.user.id,
    targetType: "NotificationPreference",
    targetId: updated.id,
    newValue: {
      emailEnabled: updated.emailEnabled,
      smsEnabled: updated.smsEnabled,
      pushEnabled: updated.pushEnabled,
      inAppEnabled: updated.inAppEnabled,
      emailConsent: updated.emailConsent,
      smsConsent: updated.smsConsent,
      pushConsent: updated.pushConsent,
      marketingOptIn: updated.marketingOptIn,
    },
  });

  return toNotificationPreferencesSnapshot({
    userId: updated.userId,
    emailEnabled: updated.emailEnabled,
    smsEnabled: updated.smsEnabled,
    pushEnabled: updated.pushEnabled,
    inAppEnabled: updated.inAppEnabled,
    emailConsent: updated.emailConsent,
    smsConsent: updated.smsConsent,
    pushConsent: updated.pushConsent,
    marketingOptIn: updated.marketingOptIn,
    updatedAt: updated.updatedAt,
  });
}

export async function listMyNotifications(query: ListMyNotificationsQuery) {
  const session = await requireAuthenticatedSession();
  const parsedQuery = parseListMyNotificationsQuery(query);

  const deliveries = await prisma.notificationDelivery.findMany({
    where: {
      userId: session.user.id,
      status: parsedQuery.status,
      type: parsedQuery.type,
    },
    orderBy: {
      createdAt: "desc",
    },
    take: parsedQuery.take,
    select: {
      id: true,
      type: true,
      channel: true,
      status: true,
      subject: true,
      content: true,
      recipientAddress: true,
      scheduledFor: true,
      nextAttemptAt: true,
      attemptCount: true,
      maxAttempts: true,
      failureReason: true,
      sentAt: true,
      failedAt: true,
      eventId: true,
      userId: true,
      createdAt: true,
    },
  });

  return deliveries.map((delivery) => toNotificationDeliveryListItem(delivery));
}

export async function listEventNotificationDeliveries(
  eventId: string,
  query: ListEventNotificationDeliveriesQuery,
): Promise<PagedNotificationDeliveryList> {
  const parsedQuery = parseListEventNotificationDeliveriesQuery(query);
  await requireNotificationReadPermission(eventId, "notifications.delivery.list");
  await loadEventNotificationContext(eventId);

  const skip = (parsedQuery.page - 1) * parsedQuery.pageSize;

  const whereClause = {
    eventId,
    type: parsedQuery.type,
    channel: parsedQuery.channel,
    status: parsedQuery.status,
    userId: parsedQuery.userId,
  };

  const [total, deliveries] = await Promise.all([
    prisma.notificationDelivery.count({
      where: whereClause,
    }),
    prisma.notificationDelivery.findMany({
      where: whereClause,
      orderBy: {
        createdAt: "desc",
      },
      skip,
      take: parsedQuery.pageSize,
      select: {
        id: true,
        type: true,
        channel: true,
        status: true,
        subject: true,
        content: true,
        recipientAddress: true,
        scheduledFor: true,
        nextAttemptAt: true,
        attemptCount: true,
        maxAttempts: true,
        failureReason: true,
        sentAt: true,
        failedAt: true,
        eventId: true,
        userId: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    items: deliveries.map((delivery) => toNotificationDeliveryListItem(delivery)),
    total,
    page: parsedQuery.page,
    pageSize: parsedQuery.pageSize,
  };
}

import assert from "node:assert/strict";
import test from "node:test";
import {
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationType,
} from "@prisma/client";
import { getRetryDelayMs } from "@/domains/integrations/schemas";
import { dispatchNotificationChannel } from "@/domains/notifications/adapters";
import {
  getNotificationRetryDelayMs,
  isNotificationLeaseClaimable,
  renderReminderMessage,
} from "@/domains/notifications/schemas";

test("dispatchNotificationChannel never reports unconfigured SMS or PUSH as delivered", async () => {
  const smsMissingUrl = await dispatchNotificationChannel(NotificationChannel.SMS, {
    type: NotificationType.EVENT_UPDATE,
    content: "Gate B is now open.",
    recipientAddress: "+251911000000",
    user: { id: "user_1", email: "user@example.com" },
  });

  assert.equal(smsMissingUrl.success, false);
  assert.equal(smsMissingUrl.responseCode, "PROVIDER_NOT_CONFIGURED");
  assert.equal(smsMissingUrl.provider, "UNCONFIGURED_SMS");

  const smsMissingPhone = await dispatchNotificationChannel(NotificationChannel.SMS, {
    type: NotificationType.EVENT_UPDATE,
    content: "Gate B is now open.",
    user: { id: "user_1", email: "user@example.com" },
  });

  assert.equal(smsMissingPhone.success, false);
  assert.equal(smsMissingPhone.responseCode, "SMS_ADDRESS_MISSING");

  const pushMissingUrl = await dispatchNotificationChannel(NotificationChannel.PUSH, {
    type: NotificationType.EVENT_UPDATE,
    subject: "Schedule Update",
    content: "Main stage starts in 15 minutes.",
    user: { id: "user_1", email: "user@example.com" },
  });

  assert.equal(pushMissingUrl.success, false);
  assert.equal(pushMissingUrl.responseCode, "PROVIDER_NOT_CONFIGURED");
  assert.equal(pushMissingUrl.provider, "UNCONFIGURED_PUSH");

  const inAppResult = await dispatchNotificationChannel(NotificationChannel.IN_APP, {
    type: NotificationType.EVENT_UPDATE,
    subject: "Schedule Update",
    content: "Main stage starts in 15 minutes.",
    user: { id: "user_1", email: "user@example.com" },
  });

  assert.equal(inAppResult.success, true);
  assert.equal(inAppResult.provider, "INTERNAL_IN_APP");
  assert.equal(inAppResult.responseCode, "IN_APP_STORED");
});

test("isNotificationLeaseClaimable prevents duplicate worker claims and recovers expired leases", () => {
  const nowDate = new Date("2026-06-01T12:00:00.000Z");
  const leaseMs = 5 * 60 * 1000;

  // Due & unlocked -> claimable
  assert.equal(
    isNotificationLeaseClaimable(
      {
        status: NotificationDeliveryStatus.PENDING,
        lockedAt: null,
        nextAttemptAt: new Date(nowDate.getTime() - 1_000),
      },
      nowDate,
      leaseMs,
    ),
    true,
  );

  // Active lock inside lease window -> NOT claimable
  assert.equal(
    isNotificationLeaseClaimable(
      {
        status: NotificationDeliveryStatus.PENDING,
        lockedAt: new Date(nowDate.getTime() - 60_000),
        nextAttemptAt: new Date(nowDate.getTime() - 1_000),
      },
      nowDate,
      leaseMs,
    ),
    false,
  );

  // Expired lock (worker crashed) -> claimable for recovery
  assert.equal(
    isNotificationLeaseClaimable(
      {
        status: NotificationDeliveryStatus.PENDING,
        lockedAt: new Date(nowDate.getTime() - leaseMs - 1_000),
        nextAttemptAt: new Date(nowDate.getTime() - 1_000),
      },
      nowDate,
      leaseMs,
    ),
    true,
  );

  // Scheduled for future -> NOT claimable
  assert.equal(
    isNotificationLeaseClaimable(
      {
        status: NotificationDeliveryStatus.PENDING,
        lockedAt: null,
        nextAttemptAt: new Date(nowDate.getTime() + 10_000),
      },
      nowDate,
      leaseMs,
    ),
    false,
  );

  // Non-pending status -> NOT claimable
  assert.equal(
    isNotificationLeaseClaimable(
      {
        status: NotificationDeliveryStatus.SENT,
        lockedAt: null,
        nextAttemptAt: new Date(nowDate.getTime() - 1_000),
      },
      nowDate,
      leaseMs,
    ),
    false,
  );
});

test("retry backoff helpers scale exponentially and cap at one hour", () => {
  assert.equal(getNotificationRetryDelayMs(1), 45_000);
  assert.equal(getNotificationRetryDelayMs(2), 90_000);
  assert.equal(getNotificationRetryDelayMs(20), 3_600_000);

  assert.equal(getRetryDelayMs(1), 30_000);
  assert.equal(getRetryDelayMs(3), 120_000);
  assert.equal(getRetryDelayMs(20), 3_600_000);
});

test("renderReminderMessage formats schedule in the event configured timezone", () => {
  // 2026-06-15T15:00:00Z is 6:00 PM in Africa/Addis_Ababa (UTC+3) and 11:00 AM in America/New_York (EDT UTC-4)
  const startAt = new Date("2026-06-15T15:00:00.000Z");

  const addisMessage = renderReminderMessage({
    eventTitle: "Addis Tech Summit",
    startAt,
    timezone: "Africa/Addis_Ababa",
    template: "{{eventTitle}} @ {{startAt}} ({{timezone}})",
  });

  const nyMessage = renderReminderMessage({
    eventTitle: "NYC Tech Summit",
    startAt,
    timezone: "America/New_York",
    template: "{{eventTitle}} @ {{startAt}} ({{timezone}})",
  });

  assert.match(addisMessage, /6:00\s*PM/i);
  assert.match(addisMessage, /Africa\/Addis_Ababa/);
  assert.match(nyMessage, /11:00\s*AM/i);
  assert.match(nyMessage, /America\/New_York/);
});

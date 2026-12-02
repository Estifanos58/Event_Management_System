import { NotificationChannel, NotificationType, type Prisma } from "@prisma/client";
import { sendEmail } from "@/core/email/sender";
import { renderNotificationEmailTemplate } from "@/core/email/templates";
import { env } from "@/core/env";

type NotificationDispatchInput = {
  type: NotificationType;
  subject?: string;
  content: string;
  metadata?: Prisma.JsonValue;
  recipientAddress?: string;
  user: {
    id: string;
    email: string;
  };
};

export type NotificationDispatchResult = {
  success: boolean;
  provider: string;
  responseCode?: string;
  responseMessage?: string;
  resolvedRecipientAddress?: string;
};

function normalizeOptionalText(value?: string) {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

function resolveRecipientAddress(
  channel: NotificationChannel,
  input: NotificationDispatchInput,
) {
  if (channel === NotificationChannel.EMAIL) {
    return normalizeOptionalText(input.recipientAddress) ?? input.user.email;
  }

  return normalizeOptionalText(input.recipientAddress);
}

async function dispatchWebhookProvider(input: {
  url: string;
  authToken?: string;
  provider: string;
  successCode: string;
  payload: Record<string, unknown>;
  resolvedRecipientAddress?: string;
}): Promise<NotificationDispatchResult> {
  const response = await fetch(input.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(input.authToken ? { Authorization: `Bearer ${input.authToken}` } : {}),
    },
    body: JSON.stringify(input.payload),
    signal: AbortSignal.timeout(10_000),
  });

  const bodyText = (await response.text()).slice(0, 500).trim();

  if (!response.ok) {
    return {
      success: false,
      provider: input.provider,
      responseCode: `HTTP_${response.status}`,
      responseMessage: bodyText || `Provider returned HTTP ${response.status}.`,
      resolvedRecipientAddress: input.resolvedRecipientAddress,
    };
  }

  return {
    success: true,
    provider: input.provider,
    responseCode: input.successCode,
    responseMessage: bodyText || "Dispatched to configured webhook provider.",
    resolvedRecipientAddress: input.resolvedRecipientAddress,
  };
}

export async function dispatchNotificationChannel(
  channel: NotificationChannel,
  input: NotificationDispatchInput,
): Promise<NotificationDispatchResult> {
  const resolvedRecipientAddress = resolveRecipientAddress(channel, input);

  if (channel === NotificationChannel.IN_APP) {
    return {
      success: true,
      provider: "INTERNAL_IN_APP",
      responseCode: "IN_APP_STORED",
      responseMessage: "In-app notification stored.",
      resolvedRecipientAddress,
    };
  }

  if (channel === NotificationChannel.PUSH) {
    const pushWebhookUrl = normalizeOptionalText(env.PUSH_WEBHOOK_URL);

    if (!pushWebhookUrl) {
      return {
        success: false,
        provider: "UNCONFIGURED_PUSH",
        responseCode: "PROVIDER_NOT_CONFIGURED",
        responseMessage:
          "Push notification delivery failed: no push provider (PUSH_WEBHOOK_URL) is configured.",
        resolvedRecipientAddress,
      };
    }

    return dispatchWebhookProvider({
      url: pushWebhookUrl,
      authToken: normalizeOptionalText(env.PUSH_WEBHOOK_AUTH_TOKEN),
      provider: "PUSH_WEBHOOK",
      successCode: "PUSH_DELIVERED",
      resolvedRecipientAddress,
      payload: {
        channel: NotificationChannel.PUSH,
        type: input.type,
        userId: input.user.id,
        recipientAddress: resolvedRecipientAddress,
        title: input.subject,
        body: input.content,
        metadata: input.metadata,
      },
    });
  }

  if (channel === NotificationChannel.EMAIL) {
    if (!resolvedRecipientAddress || !resolvedRecipientAddress.includes("@")) {
      return {
        success: false,
        provider: "GMAIL_SMTP",
        responseCode: "EMAIL_ADDRESS_MISSING",
        responseMessage: "Recipient email is unavailable.",
      };
    }

    const rendered = await renderNotificationEmailTemplate({
      type: input.type,
      subject: input.subject,
      content: input.content,
      metadata: input.metadata,
      recipient: input.user,
    });

    const sendResult = await sendEmail({
      to: resolvedRecipientAddress,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });

    return {
      success: sendResult.success,
      provider: sendResult.provider,
      responseCode: sendResult.responseCode,
      responseMessage: sendResult.responseMessage,
      resolvedRecipientAddress,
    };
  }

  // SMS channel
  const smsWebhookUrl = normalizeOptionalText(env.SMS_WEBHOOK_URL);

  if (!resolvedRecipientAddress) {
    return {
      success: false,
      provider: smsWebhookUrl ? "SMS_WEBHOOK" : "UNCONFIGURED_SMS",
      responseCode: "SMS_ADDRESS_MISSING",
      responseMessage: "Recipient phone number is unavailable.",
    };
  }

  if (!smsWebhookUrl) {
    return {
      success: false,
      provider: "UNCONFIGURED_SMS",
      responseCode: "PROVIDER_NOT_CONFIGURED",
      responseMessage:
        "SMS delivery failed: no SMS provider (SMS_WEBHOOK_URL) is configured.",
      resolvedRecipientAddress,
    };
  }

  return dispatchWebhookProvider({
    url: smsWebhookUrl,
    authToken: normalizeOptionalText(env.SMS_WEBHOOK_AUTH_TOKEN),
    provider: "SMS_WEBHOOK",
    successCode: "SMS_DELIVERED",
    resolvedRecipientAddress,
    payload: {
      channel: NotificationChannel.SMS,
      type: input.type,
      userId: input.user.id,
      to: resolvedRecipientAddress,
      subject: input.subject,
      message: input.content,
      metadata: input.metadata,
    },
  });
}

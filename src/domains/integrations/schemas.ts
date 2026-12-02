import crypto from "node:crypto";
import {
  InboundProviderEventStatus,
  Prisma,
  ScopeType,
  WebhookEndpointStatus,
  WebhookEventType,
  WebhookOutboxStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { createAccessContext, requirePermission } from "@/domains/identity/guards";
import { IntegrationDomainError } from "@/domains/integrations/errors";
import {
  INTEGRATION_PROVIDER_TYPES,
  type CreateWebhookEndpointInput,
  type InboundProviderEventListItem,
  type InboundProviderEventListQuery,
  type IngestInboundProviderCallbackInput,
  type IntegrationProviderType,
  type ListWebhookOutboxEventsQuery,
  type PublishWebhookEventInput,
  type ReplayWebhookEventsInput,
  type UpdateWebhookEndpointInput,
  type WebhookEndpointListItem,
  type WebhookOutboxListItem,
} from "@/domains/integrations/types";

export const REPLAY_RETENTION_DAYS = 30;
export const DELIVERY_BATCH_SIZE = 25;
export const MAX_DELIVERY_ATTEMPTS = 12;
export const WEBHOOK_LOCK_LEASE_MS = 5 * 60 * 1_000;

export const WEBHOOK_EVENT_TOPIC_MAP: Record<WebhookEventType, string> = {
  [WebhookEventType.RESERVATION_CREATED]: "reservation.created",
  [WebhookEventType.RESERVATION_EXPIRED]: "reservation.expired",
  [WebhookEventType.ORDER_COMPLETED]: "order.completed",
  [WebhookEventType.PAYMENT_CAPTURED]: "payment.captured",
  [WebhookEventType.TICKET_ISSUED]: "ticket.issued",
  [WebhookEventType.TICKET_TRANSFERRED]: "ticket.transferred",
  [WebhookEventType.TICKET_CHECKED_IN]: "ticket.checked_in",
  [WebhookEventType.REFUND_PROCESSED]: "refund.processed",
  [WebhookEventType.EVENT_PUBLISHED]: "event.published",
  [WebhookEventType.EVENT_CANCELLED]: "event.cancelled",
};

const TOPIC_TO_EVENT_TYPE = new Map<string, WebhookEventType>(
  Object.entries(WEBHOOK_EVENT_TOPIC_MAP).map(([eventType, topic]) => [
    topic.toLowerCase(),
    eventType as WebhookEventType,
  ]),
);

const WEBHOOK_EVENT_TYPE_VALUES = Object.values(WebhookEventType);

const createWebhookEndpointInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  url: z.url().max(2_000),
  eventTypes: z.array(z.string().trim().min(1)).min(1).max(20),
  signingKeyId: z.string().trim().min(4).max(120).optional(),
  signingSecret: z.string().trim().min(8).max(500).optional(),
  status: z.enum(WebhookEndpointStatus).optional(),
});

const updateWebhookEndpointInputSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  url: z.url().max(2_000).optional(),
  eventTypes: z.array(z.string().trim().min(1)).min(1).max(20).optional(),
  status: z.enum(WebhookEndpointStatus).optional(),
  rotateSigningKey: z.boolean().optional(),
  newSigningKeyId: z.string().trim().min(4).max(120).optional(),
  newSigningSecret: z.string().trim().min(8).max(500).optional(),
});

const publishWebhookEventInputSchema = z.object({
  eventType: z.string().trim().min(3).max(80),
  payload: z.unknown(),
  metadata: z.unknown().optional(),
  idempotencyKey: z.string().trim().min(8).max(160).optional(),
  maxAttempts: z.coerce.number().int().min(1).max(MAX_DELIVERY_ATTEMPTS).optional(),
});

const listWebhookOutboxEventsQuerySchema = z.object({
  status: z.enum(WebhookOutboxStatus).optional(),
  eventType: z.string().trim().min(3).max(80).optional(),
  take: z.coerce.number().int().min(1).max(200).optional(),
});

const replayWebhookEventsInputSchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  eventTypes: z.array(z.string().trim().min(3).max(80)).max(20).optional(),
  maxEvents: z.coerce.number().int().min(1).max(200).optional(),
});

const ingestInboundProviderCallbackInputSchema = z.object({
  providerType: z.enum(INTEGRATION_PROVIDER_TYPES),
  provider: z.string().trim().min(2).max(120),
  signature: z.string().trim().max(500).optional(),
  rawBody: z.string().min(1).max(2_000_000),
  payload: z.unknown(),
  providerEventId: z.string().trim().max(200).optional(),
  eventType: z.string().trim().max(120).optional(),
  orgId: z.string().trim().max(120).optional(),
  eventId: z.string().trim().max(120).optional(),
});

const inboundProviderEventListQuerySchema = z.object({
  providerType: z.enum(INTEGRATION_PROVIDER_TYPES).optional(),
  status: z.enum(InboundProviderEventStatus).optional(),
  take: z.coerce.number().int().min(1).max(200).optional(),
});

export function now() {
  return new Date();
}

export function normalizeOptionalText(value?: string) {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

export function truncateText(value: string, maxLength: number) {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength)}...`;
}

export function toJsonValue(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined) {
    return undefined;
  }

  return value as Prisma.InputJsonValue;
}

export function toEventScope(scopeId: string) {
  return createAccessContext(ScopeType.EVENT, scopeId);
}

export async function requireIntegrationReadPermission(eventId: string, action: string) {
  return requirePermission({
    context: toEventScope(eventId),
    permission: "event.read",
    action,
    targetType: "Event",
    targetId: eventId,
  });
}

export async function requireIntegrationManagePermission(eventId: string, action: string) {
  return requirePermission({
    context: toEventScope(eventId),
    permission: "event.manage",
    action,
    targetType: "Event",
    targetId: eventId,
  });
}

export async function loadEventIntegrationContext(eventId: string) {
  const event = await prisma.event.findUnique({
    where: {
      id: eventId,
    },
    select: {
      id: true,
      orgId: true,
    },
  });

  if (!event) {
    throw new IntegrationDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  return event;
}

export function generateSigningSecret() {
  return crypto.randomBytes(32).toString("hex");
}

export function generateSigningKeyId() {
  return `whk_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export function normalizeWebhookEventType(rawValue: string): WebhookEventType {
  const normalized = rawValue.trim();
  if (!normalized) {
    throw new IntegrationDomainError(
      422,
      "UNPROCESSABLE_INTEGRATION",
      "Webhook event type cannot be empty.",
    );
  }

  const topicMatch = TOPIC_TO_EVENT_TYPE.get(normalized.toLowerCase());
  if (topicMatch) {
    return topicMatch;
  }

  const enumCandidate = normalized
    .toUpperCase()
    .replace(/[.\-\s]+/g, "_") as WebhookEventType;

  if (WEBHOOK_EVENT_TYPE_VALUES.includes(enumCandidate)) {
    return enumCandidate;
  }

  throw new IntegrationDomainError(
    422,
    "UNPROCESSABLE_INTEGRATION",
    `Unsupported webhook event type: ${rawValue}`,
  );
}

export function toWebhookEventTopic(eventType: WebhookEventType) {
  return WEBHOOK_EVENT_TOPIC_MAP[eventType];
}

export function normalizeWebhookEventTypeList(eventTypes: string[]) {
  return Array.from(
    new Set(eventTypes.map((eventType) => normalizeWebhookEventType(eventType))),
  );
}

export function parseStoredWebhookEventTypes(value: Prisma.JsonValue | null): WebhookEventType[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const parsed: WebhookEventType[] = [];

  for (const entry of value) {
    if (typeof entry !== "string") {
      continue;
    }

    try {
      parsed.push(normalizeWebhookEventType(entry));
    } catch {
      continue;
    }
  }

  return Array.from(new Set(parsed));
}

export function getRetryDelayMs(attemptCount: number) {
  const baseSeconds = 30;
  const exponent = Math.max(0, attemptCount - 1);
  const delaySeconds = Math.min(3_600, baseSeconds * 2 ** exponent);
  return delaySeconds * 1_000;
}

export function signOutboundPayload(timestamp: string, rawBody: string, secret: string) {
  const digest = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  return `sha256=${digest}`;
}

export function parseCreateWebhookEndpointInput(input: CreateWebhookEndpointInput) {
  const parsed = createWebhookEndpointInputSchema.parse(input);

  return {
    name: parsed.name,
    url: parsed.url,
    eventTypes: normalizeWebhookEventTypeList(parsed.eventTypes),
    signingKeyId: normalizeOptionalText(parsed.signingKeyId),
    signingSecret: normalizeOptionalText(parsed.signingSecret),
    status: parsed.status ?? WebhookEndpointStatus.ACTIVE,
  };
}

export function parseUpdateWebhookEndpointInput(input: UpdateWebhookEndpointInput) {
  const parsed = updateWebhookEndpointInputSchema.parse(input);

  return {
    name: normalizeOptionalText(parsed.name),
    url: normalizeOptionalText(parsed.url),
    eventTypes: parsed.eventTypes
      ? normalizeWebhookEventTypeList(parsed.eventTypes)
      : undefined,
    status: parsed.status,
    rotateSigningKey: parsed.rotateSigningKey ?? false,
    newSigningKeyId: normalizeOptionalText(parsed.newSigningKeyId),
    newSigningSecret: normalizeOptionalText(parsed.newSigningSecret),
  };
}

export function parsePublishWebhookEventInput(input: PublishWebhookEventInput) {
  const parsed = publishWebhookEventInputSchema.parse(input);

  return {
    eventType: normalizeWebhookEventType(parsed.eventType),
    payload: parsed.payload,
    metadata: parsed.metadata,
    idempotencyKey: normalizeOptionalText(parsed.idempotencyKey),
    maxAttempts: parsed.maxAttempts ?? 8,
  };
}

export function parseListWebhookOutboxEventsQuery(input: ListWebhookOutboxEventsQuery) {
  const parsed = listWebhookOutboxEventsQuerySchema.parse(input);

  return {
    status: parsed.status,
    eventType: parsed.eventType ? normalizeWebhookEventType(parsed.eventType) : undefined,
    take: parsed.take ?? 100,
  };
}

export function parseReplayWebhookEventsInput(input: ReplayWebhookEventsInput) {
  const parsed = replayWebhookEventsInputSchema.parse(input);

  const parsedFrom = parsed.from ? new Date(parsed.from) : undefined;
  const parsedTo = parsed.to ? new Date(parsed.to) : undefined;

  const to = parsedTo ?? now();
  const from = parsedFrom ?? new Date(to.getTime() - 24 * 60 * 60 * 1_000);

  if (from.getTime() > to.getTime()) {
    throw new IntegrationDomainError(
      422,
      "UNPROCESSABLE_INTEGRATION",
      "Replay range is invalid. `from` must be before `to`.",
    );
  }

  const replayWindowFloor = new Date(
    now().getTime() - REPLAY_RETENTION_DAYS * 24 * 60 * 60 * 1_000,
  );

  if (from.getTime() < replayWindowFloor.getTime()) {
    throw new IntegrationDomainError(
      422,
      "UNPROCESSABLE_INTEGRATION",
      `Replay window exceeds retention of ${REPLAY_RETENTION_DAYS} days.`,
    );
  }

  return {
    from,
    to,
    eventTypes: parsed.eventTypes
      ? normalizeWebhookEventTypeList(parsed.eventTypes)
      : undefined,
    maxEvents: parsed.maxEvents ?? 100,
  };
}

export function parseIngestInboundProviderCallbackInput(input: IngestInboundProviderCallbackInput) {
  const parsed = ingestInboundProviderCallbackInputSchema.parse(input);

  return {
    providerType: parsed.providerType,
    provider: parsed.provider.trim().toUpperCase(),
    signature: normalizeOptionalText(parsed.signature),
    rawBody: parsed.rawBody,
    payload: parsed.payload,
    providerEventId: normalizeOptionalText(parsed.providerEventId),
    eventType: normalizeOptionalText(parsed.eventType),
    orgId: normalizeOptionalText(parsed.orgId),
    eventId: normalizeOptionalText(parsed.eventId),
  };
}

export function parseInboundProviderEventListQuery(input: InboundProviderEventListQuery) {
  const parsed = inboundProviderEventListQuerySchema.parse(input);

  return {
    providerType: parsed.providerType,
    status: parsed.status,
    take: parsed.take ?? 100,
  };
}

export function toWebhookEndpointListItem(endpoint: {
  id: string;
  name: string;
  url: string;
  status: WebhookEndpointStatus;
  subscribedEventTypes: Prisma.JsonValue;
  activeSigningKeyId: string;
  previousSigningKeyId: string | null;
  lastRotatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): WebhookEndpointListItem {
  const eventTypes = parseStoredWebhookEventTypes(endpoint.subscribedEventTypes);

  return {
    id: endpoint.id,
    name: endpoint.name,
    url: endpoint.url,
    status: endpoint.status,
    eventTypes: eventTypes.map((eventType) => toWebhookEventTopic(eventType)),
    activeSigningKeyId: endpoint.activeSigningKeyId,
    previousSigningKeyId: endpoint.previousSigningKeyId ?? undefined,
    lastRotatedAt: endpoint.lastRotatedAt?.toISOString(),
    createdAt: endpoint.createdAt.toISOString(),
    updatedAt: endpoint.updatedAt.toISOString(),
  };
}

export function toWebhookOutboxListItem(event: {
  id: string;
  eventType: WebhookEventType;
  status: WebhookOutboxStatus;
  idempotencyKey: string;
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt: Date;
  deadLetteredAt: Date | null;
  deliveredAt: Date | null;
  createdAt: Date;
  lastError: string | null;
}): WebhookOutboxListItem {
  return {
    id: event.id,
    eventType: toWebhookEventTopic(event.eventType),
    eventTypeEnum: event.eventType,
    status: event.status,
    idempotencyKey: event.idempotencyKey,
    attemptCount: event.attemptCount,
    maxAttempts: event.maxAttempts,
    nextAttemptAt: event.nextAttemptAt.toISOString(),
    deadLetteredAt: event.deadLetteredAt?.toISOString(),
    deliveredAt: event.deliveredAt?.toISOString(),
    createdAt: event.createdAt.toISOString(),
    lastError: event.lastError ?? undefined,
  };
}

export function toInboundProviderEventListItem(event: {
  id: string;
  providerType: IntegrationProviderType;
  provider: string;
  providerEventId: string;
  eventType: string | null;
  status: InboundProviderEventStatus;
  createdAt: Date;
  processedAt: Date | null;
  errorMessage: string | null;
}): InboundProviderEventListItem {
  return {
    id: event.id,
    providerType: event.providerType,
    provider: event.provider,
    providerEventId: event.providerEventId,
    eventType: event.eventType ?? undefined,
    status: event.status,
    createdAt: event.createdAt.toISOString(),
    processedAt: event.processedAt?.toISOString(),
    errorMessage: event.errorMessage ?? undefined,
  };
}

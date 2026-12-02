import { Prisma, ScopeType } from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { prisma } from "@/core/db/prisma";
import { IntegrationDomainError } from "@/domains/integrations/errors";
import {
  WEBHOOK_EVENT_TOPIC_MAP,
  generateSigningKeyId,
  generateSigningSecret,
  loadEventIntegrationContext,
  now,
  parseCreateWebhookEndpointInput,
  parseStoredWebhookEventTypes,
  parseUpdateWebhookEndpointInput,
  requireIntegrationManagePermission,
  requireIntegrationReadPermission,
  toWebhookEndpointListItem,
  toWebhookEventTopic,
} from "@/domains/integrations/schemas";
import type {
  CreateWebhookEndpointInput,
  UpdateWebhookEndpointInput,
} from "@/domains/integrations/types";

export function listSupportedWebhookEventTopics() {
  return Object.values(WEBHOOK_EVENT_TOPIC_MAP);
}

export async function createWebhookEndpoint(
  eventId: string,
  input: CreateWebhookEndpointInput,
) {
  const parsed = parseCreateWebhookEndpointInput(input);
  const authz = await requireIntegrationManagePermission(
    eventId,
    "integrations.webhooks.endpoint.create",
  );
  const event = await loadEventIntegrationContext(eventId);

  const endpoint = await prisma.webhookEndpoint.create({
    data: {
      orgId: event.orgId,
      eventId: event.id,
      name: parsed.name,
      url: parsed.url,
      status: parsed.status,
      subscribedEventTypes: parsed.eventTypes as unknown as Prisma.InputJsonValue,
      activeSigningKeyId: parsed.signingKeyId ?? generateSigningKeyId(),
      activeSigningSecret: parsed.signingSecret ?? generateSigningSecret(),
      createdBy: authz.session.user.id,
    },
    select: {
      id: true,
      name: true,
      url: true,
      status: true,
      subscribedEventTypes: true,
      activeSigningKeyId: true,
      previousSigningKeyId: true,
      lastRotatedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  await writeAuditEvent({
    actorId: authz.session.user.id,
    action: "integrations.webhooks.endpoint.created",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "WebhookEndpoint",
    targetId: endpoint.id,
    newValue: {
      name: endpoint.name,
      status: endpoint.status,
      eventTypes: parseStoredWebhookEventTypes(endpoint.subscribedEventTypes).map((eventType) =>
        toWebhookEventTopic(eventType),
      ),
      signingKeyId: endpoint.activeSigningKeyId,
    },
  });

  return toWebhookEndpointListItem(endpoint);
}

export async function listWebhookEndpoints(eventId: string) {
  await requireIntegrationReadPermission(eventId, "integrations.webhooks.endpoint.list");
  const event = await loadEventIntegrationContext(eventId);

  const endpoints = await prisma.webhookEndpoint.findMany({
    where: {
      orgId: event.orgId,
      OR: [{ eventId: event.id }, { eventId: null }],
    },
    orderBy: [{ createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      url: true,
      status: true,
      subscribedEventTypes: true,
      activeSigningKeyId: true,
      previousSigningKeyId: true,
      lastRotatedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return endpoints.map((endpoint) => toWebhookEndpointListItem(endpoint));
}

export async function updateWebhookEndpoint(
  eventId: string,
  endpointId: string,
  input: UpdateWebhookEndpointInput,
) {
  const parsed = parseUpdateWebhookEndpointInput(input);
  const authz = await requireIntegrationManagePermission(
    eventId,
    "integrations.webhooks.endpoint.update",
  );
  const event = await loadEventIntegrationContext(eventId);

  const endpoint = await prisma.webhookEndpoint.findFirst({
    where: {
      id: endpointId,
      orgId: event.orgId,
      OR: [{ eventId: event.id }, { eventId: null }],
    },
  });

  if (!endpoint) {
    throw new IntegrationDomainError(
      404,
      "WEBHOOK_ENDPOINT_NOT_FOUND",
      "Webhook endpoint not found.",
    );
  }

  const nextActiveSigningSecret = parsed.rotateSigningKey
    ? parsed.newSigningSecret ?? generateSigningSecret()
    : endpoint.activeSigningSecret;

  const nextActiveSigningKeyId = parsed.rotateSigningKey
    ? parsed.newSigningKeyId ?? generateSigningKeyId()
    : endpoint.activeSigningKeyId;

  const updated = await prisma.webhookEndpoint.update({
    where: {
      id: endpoint.id,
    },
    data: {
      name: parsed.name,
      url: parsed.url,
      status: parsed.status,
      subscribedEventTypes: parsed.eventTypes
        ? (parsed.eventTypes as unknown as Prisma.InputJsonValue)
        : undefined,
      activeSigningSecret: nextActiveSigningSecret,
      activeSigningKeyId: nextActiveSigningKeyId,
      previousSigningSecret: parsed.rotateSigningKey
        ? endpoint.activeSigningSecret
        : endpoint.previousSigningSecret,
      previousSigningKeyId: parsed.rotateSigningKey
        ? endpoint.activeSigningKeyId
        : endpoint.previousSigningKeyId,
      lastRotatedAt: parsed.rotateSigningKey ? now() : endpoint.lastRotatedAt,
    },
    select: {
      id: true,
      name: true,
      url: true,
      status: true,
      subscribedEventTypes: true,
      activeSigningKeyId: true,
      previousSigningKeyId: true,
      lastRotatedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  await writeAuditEvent({
    actorId: authz.session.user.id,
    action: parsed.rotateSigningKey
      ? "integrations.webhooks.endpoint.key_rotated"
      : "integrations.webhooks.endpoint.updated",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "WebhookEndpoint",
    targetId: endpoint.id,
    newValue: {
      status: updated.status,
      eventTypes: parseStoredWebhookEventTypes(updated.subscribedEventTypes).map((eventType) =>
        toWebhookEventTopic(eventType),
      ),
      activeSigningKeyId: updated.activeSigningKeyId,
      previousSigningKeyId: updated.previousSigningKeyId,
    },
  });

  return toWebhookEndpointListItem(updated);
}

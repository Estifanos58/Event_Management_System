import crypto from "node:crypto";
import {
  Prisma,
  ScopeType,
  WebhookDeliveryStatus,
  WebhookEndpointStatus,
  WebhookEventType,
  WebhookOutboxStatus,
} from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { prisma } from "@/core/db/prisma";
import { logError } from "@/core/observability/logger";
import {
  DELIVERY_BATCH_SIZE,
  REPLAY_RETENTION_DAYS,
  WEBHOOK_LOCK_LEASE_MS,
  getRetryDelayMs,
  loadEventIntegrationContext,
  now,
  parseListWebhookOutboxEventsQuery,
  parsePublishWebhookEventInput,
  parseReplayWebhookEventsInput,
  parseStoredWebhookEventTypes,
  requireIntegrationManagePermission,
  requireIntegrationReadPermission,
  signOutboundPayload,
  toJsonValue,
  toWebhookEventTopic,
  toWebhookOutboxListItem,
  truncateText,
} from "@/domains/integrations/schemas";
import type {
  IntegrationsMaintenanceResult,
  ListWebhookOutboxEventsQuery,
  PublishWebhookEventInput,
  ReplayWebhookEventsInput,
} from "@/domains/integrations/types";

export async function publishWebhookEvent(
  eventId: string,
  input: PublishWebhookEventInput,
) {
  const parsed = parsePublishWebhookEventInput(input);
  const authz = await requireIntegrationManagePermission(
    eventId,
    "integrations.webhooks.event.publish",
  );
  const event = await loadEventIntegrationContext(eventId);

  const idempotencyKey =
    parsed.idempotencyKey ??
    `evt:${event.id}:${parsed.eventType}:${crypto.randomUUID().replace(/-/g, "")}`;

  try {
    const created = await prisma.webhookOutboxEvent.create({
      data: {
        orgId: event.orgId,
        eventId: event.id,
        eventType: parsed.eventType,
        idempotencyKey,
        payload: toJsonValue(parsed.payload) ?? ({} as Prisma.InputJsonValue),
        metadata: toJsonValue(parsed.metadata),
        maxAttempts: parsed.maxAttempts,
        nextAttemptAt: now(),
      },
      select: {
        id: true,
        eventType: true,
        status: true,
        idempotencyKey: true,
        attemptCount: true,
        maxAttempts: true,
        nextAttemptAt: true,
        deadLetteredAt: true,
        deliveredAt: true,
        createdAt: true,
        lastError: true,
      },
    });

    await writeAuditEvent({
      actorId: authz.session.user.id,
      action: "integrations.webhooks.event.enqueued",
      scopeType: ScopeType.EVENT,
      scopeId: eventId,
      targetType: "WebhookOutboxEvent",
      targetId: created.id,
      newValue: {
        eventType: toWebhookEventTopic(created.eventType),
        idempotencyKey: created.idempotencyKey,
      },
    });

    return {
      idempotent: false,
      event: toWebhookOutboxListItem(created),
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const existing = await prisma.webhookOutboxEvent.findUnique({
        where: {
          idempotencyKey,
        },
        select: {
          id: true,
          eventType: true,
          status: true,
          idempotencyKey: true,
          attemptCount: true,
          maxAttempts: true,
          nextAttemptAt: true,
          deadLetteredAt: true,
          deliveredAt: true,
          createdAt: true,
          lastError: true,
        },
      });

      if (existing) {
        return {
          idempotent: true,
          event: toWebhookOutboxListItem(existing),
        };
      }
    }

    throw error;
  }
}

export async function listWebhookOutboxEvents(
  eventId: string,
  query: ListWebhookOutboxEventsQuery,
) {
  const parsed = parseListWebhookOutboxEventsQuery(query);
  await requireIntegrationReadPermission(eventId, "integrations.webhooks.outbox.list");
  await loadEventIntegrationContext(eventId);

  const events = await prisma.webhookOutboxEvent.findMany({
    where: {
      eventId,
      status: parsed.status,
      eventType: parsed.eventType,
    },
    orderBy: [{ createdAt: "desc" }],
    take: parsed.take,
    select: {
      id: true,
      eventType: true,
      status: true,
      idempotencyKey: true,
      attemptCount: true,
      maxAttempts: true,
      nextAttemptAt: true,
      deadLetteredAt: true,
      deliveredAt: true,
      createdAt: true,
      lastError: true,
    },
  });

  return events.map((event) => toWebhookOutboxListItem(event));
}

export async function listWebhookDeadLetters(eventId: string, take = 100) {
  return listWebhookOutboxEvents(eventId, {
    status: WebhookOutboxStatus.DEAD_LETTER,
    take,
  });
}

export async function replayWebhookEvents(
  eventId: string,
  input: ReplayWebhookEventsInput,
) {
  const parsed = parseReplayWebhookEventsInput(input);
  const authz = await requireIntegrationManagePermission(
    eventId,
    "integrations.webhooks.replay.create",
  );
  const event = await loadEventIntegrationContext(eventId);

  const sourceEvents = await prisma.webhookOutboxEvent.findMany({
    where: {
      orgId: event.orgId,
      eventId: event.id,
      createdAt: {
        gte: parsed.from,
        lte: parsed.to,
      },
      ...(parsed.eventTypes
        ? {
            eventType: {
              in: parsed.eventTypes,
            },
          }
        : {}),
    },
    orderBy: {
      createdAt: "asc",
    },
    take: parsed.maxEvents,
  });

  let replayedCount = 0;

  for (const sourceEvent of sourceEvents) {
    await prisma.webhookOutboxEvent.create({
      data: {
        orgId: sourceEvent.orgId,
        eventId: sourceEvent.eventId,
        eventType: sourceEvent.eventType,
        eventVersion: sourceEvent.eventVersion,
        payload: sourceEvent.payload as Prisma.InputJsonValue,
        metadata: {
          replayedFromEventId: sourceEvent.id,
          replayedFromCreatedAt: sourceEvent.createdAt.toISOString(),
          replayRequestedAt: now().toISOString(),
        } as Prisma.InputJsonValue,
        idempotencyKey: `replay:${sourceEvent.id}:${crypto.randomUUID()}`,
        maxAttempts: sourceEvent.maxAttempts,
        nextAttemptAt: now(),
      },
    });

    replayedCount += 1;
  }

  await writeAuditEvent({
    actorId: authz.session.user.id,
    action: "integrations.webhooks.replay.enqueued",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "WebhookOutboxEvent",
    targetId: eventId,
    newValue: {
      replayedCount,
      from: parsed.from.toISOString(),
      to: parsed.to.toISOString(),
      eventTypes: parsed.eventTypes?.map((eventType) => toWebhookEventTopic(eventType)),
    },
  });

  return {
    replayedCount,
    from: parsed.from.toISOString(),
    to: parsed.to.toISOString(),
  };
}

type DeliveryOutcome = "delivered" | "retried" | "dead_lettered";

async function deliverWebhookOutboxEvent(outboxEvent: {
  id: string;
  orgId: string;
  eventId: string | null;
  eventType: WebhookEventType;
  eventVersion: number;
  idempotencyKey: string;
  payload: Prisma.JsonValue;
  metadata: Prisma.JsonValue | null;
  attemptCount: number;
  maxAttempts: number;
  createdAt: Date;
}): Promise<DeliveryOutcome> {
  const candidateEndpoints = await prisma.webhookEndpoint.findMany({
    where: {
      orgId: outboxEvent.orgId,
      status: WebhookEndpointStatus.ACTIVE,
      ...(outboxEvent.eventId
        ? {
            OR: [{ eventId: outboxEvent.eventId }, { eventId: null }],
          }
        : {
            eventId: null,
          }),
    },
    select: {
      id: true,
      url: true,
      subscribedEventTypes: true,
      activeSigningKeyId: true,
      activeSigningSecret: true,
    },
  });

  const endpoints = candidateEndpoints.filter((endpoint) =>
    parseStoredWebhookEventTypes(endpoint.subscribedEventTypes).includes(
      outboxEvent.eventType,
    ),
  );

  if (!endpoints.length) {
    await prisma.webhookOutboxEvent.update({
      where: {
        id: outboxEvent.id,
      },
      data: {
        status: WebhookOutboxStatus.DELIVERED,
        deliveredAt: now(),
        lastError: null,
        lockedAt: null,
        lockedBy: null,
      },
    });

    return "delivered";
  }

  const envelope = {
    id: outboxEvent.id,
    type: toWebhookEventTopic(outboxEvent.eventType),
    version: outboxEvent.eventVersion,
    occurredAt: outboxEvent.createdAt.toISOString(),
    idempotencyKey: outboxEvent.idempotencyKey,
    tenant: {
      orgId: outboxEvent.orgId,
      eventId: outboxEvent.eventId,
    },
    data: outboxEvent.payload,
    metadata: outboxEvent.metadata,
  };

  const rawBody = JSON.stringify(envelope);
  const attemptNumber = outboxEvent.attemptCount + 1;
  const failedEndpointErrors: string[] = [];

  for (const endpoint of endpoints) {
    const timestamp = now().toISOString();
    const signature = signOutboundPayload(
      timestamp,
      rawBody,
      endpoint.activeSigningSecret,
    );

    const startedAt = Date.now();
    let status: WebhookDeliveryStatus = WebhookDeliveryStatus.SUCCESS;
    let httpStatus: number | null = null;
    let responseBody: string | null = null;

    try {
      const response = await fetch(endpoint.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Webhook-Id": outboxEvent.id,
          "X-Webhook-Event": toWebhookEventTopic(outboxEvent.eventType),
          "X-Webhook-Timestamp": timestamp,
          "X-Webhook-Key-Id": endpoint.activeSigningKeyId,
          "X-Webhook-Signature": signature,
        },
        body: rawBody,
        signal: AbortSignal.timeout(10_000),
      });

      httpStatus = response.status;
      responseBody = truncateText(await response.text(), 1_000);

      if (!response.ok) {
        status = WebhookDeliveryStatus.FAILED;
      }
    } catch (error) {
      status = WebhookDeliveryStatus.FAILED;
      responseBody =
        error instanceof Error
          ? truncateText(error.message, 1_000)
          : "Unknown delivery error.";
    }

    await prisma.webhookDeliveryAttempt.create({
      data: {
        outboxEventId: outboxEvent.id,
        endpointId: endpoint.id,
        attemptNumber,
        status,
        httpStatus: httpStatus ?? undefined,
        responseBody: responseBody ?? undefined,
        responseTimeMs: Date.now() - startedAt,
        signatureKeyId: endpoint.activeSigningKeyId,
      },
    });

    if (status === WebhookDeliveryStatus.FAILED) {
      failedEndpointErrors.push(
        `endpoint:${endpoint.id}${httpStatus ? `:http_${httpStatus}` : ""}`,
      );
    }
  }

  if (!failedEndpointErrors.length) {
    await prisma.webhookOutboxEvent.update({
      where: {
        id: outboxEvent.id,
      },
      data: {
        status: WebhookOutboxStatus.DELIVERED,
        deliveredAt: now(),
        attemptCount: attemptNumber,
        nextAttemptAt: now(),
        lastError: null,
        lockedAt: null,
        lockedBy: null,
      },
    });

    return "delivered";
  }

  const shouldDeadLetter = attemptNumber >= outboxEvent.maxAttempts;

  await prisma.webhookOutboxEvent.update({
    where: {
      id: outboxEvent.id,
    },
    data: {
      status: shouldDeadLetter
        ? WebhookOutboxStatus.DEAD_LETTER
        : WebhookOutboxStatus.PENDING,
      attemptCount: attemptNumber,
      deadLetteredAt: shouldDeadLetter ? now() : null,
      nextAttemptAt: shouldDeadLetter
        ? now()
        : new Date(now().getTime() + getRetryDelayMs(attemptNumber)),
      lastError: failedEndpointErrors.join(","),
      lockedAt: null,
      lockedBy: null,
    },
  });

  if (shouldDeadLetter) {
    await writeAuditEvent({
      action: "integrations.webhooks.dead_lettered",
      scopeType: outboxEvent.eventId ? ScopeType.EVENT : ScopeType.ORGANIZATION,
      scopeId: outboxEvent.eventId ?? outboxEvent.orgId,
      targetType: "WebhookOutboxEvent",
      targetId: outboxEvent.id,
      reason: "retry_exhausted",
      newValue: {
        attemptCount: attemptNumber,
        maxAttempts: outboxEvent.maxAttempts,
        errors: failedEndpointErrors,
      },
    });

    return "dead_lettered";
  }

  return "retried";
}

export async function purgeExpiredWebhookReplayWindow() {
  const cutoff = new Date(now().getTime() - REPLAY_RETENTION_DAYS * 24 * 60 * 60 * 1_000);

  const result = await prisma.webhookOutboxEvent.deleteMany({
    where: {
      createdAt: {
        lt: cutoff,
      },
      status: {
        in: [WebhookOutboxStatus.DELIVERED, WebhookOutboxStatus.DEAD_LETTER],
      },
    },
  });

  return result.count;
}

export async function runIntegrationsMaintenance(
  eventId?: string,
  options?: {
    workerId?: string;
    leaseMs?: number;
    includePurge?: boolean;
  },
): Promise<IntegrationsMaintenanceResult> {
  const workerId =
    options?.workerId ?? `webhook-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
  const leaseMs = options?.leaseMs ?? WEBHOOK_LOCK_LEASE_MS;
  const currentTime = now();
  const staleLeaseCutoff = new Date(currentTime.getTime() - leaseMs);

  const dueEvents = await prisma.webhookOutboxEvent.findMany({
    where: {
      status: WebhookOutboxStatus.PENDING,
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
      ...(eventId ? { eventId } : {}),
    },
    orderBy: [{ nextAttemptAt: "asc" }],
    take: DELIVERY_BATCH_SIZE,
    select: {
      id: true,
      orgId: true,
      eventId: true,
      eventType: true,
      eventVersion: true,
      idempotencyKey: true,
      payload: true,
      metadata: true,
      attemptCount: true,
      maxAttempts: true,
      createdAt: true,
    },
  });

  const result: IntegrationsMaintenanceResult = {
    processed: 0,
    delivered: 0,
    retried: 0,
    deadLettered: 0,
    purged: 0,
  };

  for (const dueEvent of dueEvents) {
    const claimTime = now();
    const claim = await prisma.webhookOutboxEvent.updateMany({
      where: {
        id: dueEvent.id,
        status: WebhookOutboxStatus.PENDING,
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
      const outcome = await deliverWebhookOutboxEvent(dueEvent);
      result.processed += 1;

      if (outcome === "delivered") {
        result.delivered += 1;
      } else if (outcome === "retried") {
        result.retried += 1;
      } else if (outcome === "dead_lettered") {
        result.deadLettered += 1;
      }
    } catch (error) {
      logError("integrations.webhooks.outbox_process_failed", {
        outboxEventId: dueEvent.id,
        eventType: dueEvent.eventType,
        message: error instanceof Error ? error.message : "unknown",
      });

      const nextAttemptNumber = dueEvent.attemptCount + 1;
      const shouldDeadLetter = nextAttemptNumber >= dueEvent.maxAttempts;

      try {
        await prisma.webhookOutboxEvent.updateMany({
          where: {
            id: dueEvent.id,
            lockedBy: workerId,
          },
          data: {
            status: shouldDeadLetter
              ? WebhookOutboxStatus.DEAD_LETTER
              : WebhookOutboxStatus.PENDING,
            attemptCount: nextAttemptNumber,
            deadLetteredAt: shouldDeadLetter ? now() : null,
            nextAttemptAt: shouldDeadLetter
              ? now()
              : new Date(now().getTime() + getRetryDelayMs(nextAttemptNumber)),
            lastError:
              error instanceof Error
                ? truncateText(error.message, 500)
                : "worker_crash_recovery",
            lockedAt: null,
            lockedBy: null,
          },
        });
      } catch {
        // Stale lease cutoff ensures eventual recovery
      }
    }
  }

  if (options?.includePurge) {
    result.purged = await purgeExpiredWebhookReplayWindow();
  }

  return result;
}

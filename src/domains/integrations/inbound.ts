import { InboundProviderEventStatus, Prisma, ScopeType } from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { prisma } from "@/core/db/prisma";
import { resolveInboundProviderAdapter } from "@/domains/integrations/adapters";
import { IntegrationDomainError } from "@/domains/integrations/errors";
import {
  loadEventIntegrationContext,
  now,
  parseInboundProviderEventListQuery,
  parseIngestInboundProviderCallbackInput,
  requireIntegrationReadPermission,
  toInboundProviderEventListItem,
  toJsonValue,
  truncateText,
} from "@/domains/integrations/schemas";
import type {
  InboundProviderEventListQuery,
  IngestInboundProviderCallbackInput,
  IngestInboundProviderCallbackResult,
} from "@/domains/integrations/types";

export async function ingestInboundProviderCallback(
  input: IngestInboundProviderCallbackInput,
): Promise<IngestInboundProviderCallbackResult> {
  const parsed = parseIngestInboundProviderCallbackInput(input);
  const adapter = resolveInboundProviderAdapter(parsed.providerType, parsed.provider);

  const signatureVerified = adapter.verifySignature({
    signature: parsed.signature ?? null,
    rawBody: parsed.rawBody,
    payload: parsed.payload,
  });

  if (!signatureVerified) {
    throw new IntegrationDomainError(
      401,
      "INVALID_SIGNATURE",
      "Inbound callback signature verification failed.",
    );
  }

  const providerEventId =
    parsed.providerEventId ?? adapter.extractProviderEventId(parsed.payload);

  if (!providerEventId) {
    throw new IntegrationDomainError(
      422,
      "PROVIDER_EVENT_ID_MISSING",
      "Inbound callback is missing providerEventId.",
    );
  }

  const resolvedEventType = parsed.eventType ?? adapter.extractEventType(parsed.payload);

  const existing = await prisma.inboundProviderEvent.findUnique({
    where: {
      provider_providerEventId: {
        provider: parsed.provider,
        providerEventId,
      },
    },
  });

  if (existing?.status === InboundProviderEventStatus.PROCESSED) {
    return {
      idempotent: true,
      shouldProcess: false,
      inboundEventId: existing.id,
      providerEventId,
      provider: parsed.provider,
      providerType: parsed.providerType,
    };
  }

  if (existing) {
    await prisma.inboundProviderEvent.update({
      where: {
        id: existing.id,
      },
      data: {
        status: InboundProviderEventStatus.RECEIVED,
        signature: parsed.signature,
        payload: toJsonValue(parsed.payload) ?? ({} as Prisma.InputJsonValue),
        eventType: resolvedEventType,
        errorMessage: null,
        orgId: parsed.orgId,
        eventId: parsed.eventId,
      },
    });

    return {
      idempotent: false,
      shouldProcess: true,
      inboundEventId: existing.id,
      providerEventId,
      provider: parsed.provider,
      providerType: parsed.providerType,
    };
  }

  const created = await prisma.inboundProviderEvent.create({
    data: {
      providerType: parsed.providerType,
      provider: parsed.provider,
      providerEventId,
      eventType: resolvedEventType,
      signature: parsed.signature,
      payload: toJsonValue(parsed.payload) ?? ({} as Prisma.InputJsonValue),
      orgId: parsed.orgId,
      eventId: parsed.eventId,
      status: InboundProviderEventStatus.RECEIVED,
    },
    select: {
      id: true,
    },
  });

  return {
    idempotent: false,
    shouldProcess: true,
    inboundEventId: created.id,
    providerEventId,
    provider: parsed.provider,
    providerType: parsed.providerType,
  };
}

export async function markInboundProviderEventProcessed(
  inboundEventId: string,
  result?: unknown,
) {
  const existing = await prisma.inboundProviderEvent.findUnique({
    where: {
      id: inboundEventId,
    },
    select: {
      id: true,
      provider: true,
      providerEventId: true,
      providerType: true,
      eventId: true,
      orgId: true,
    },
  });

  if (!existing) {
    throw new IntegrationDomainError(
      404,
      "INBOUND_EVENT_NOT_FOUND",
      "Inbound provider event not found.",
    );
  }

  await prisma.inboundProviderEvent.update({
    where: {
      id: existing.id,
    },
    data: {
      status: InboundProviderEventStatus.PROCESSED,
      processedAt: now(),
      errorMessage: null,
    },
  });

  if (existing.eventId) {
    await writeAuditEvent({
      action: "integrations.inbound_callback.processed",
      scopeType: ScopeType.EVENT,
      scopeId: existing.eventId,
      targetType: "InboundProviderEvent",
      targetId: existing.id,
      newValue: {
        providerType: existing.providerType,
        provider: existing.provider,
        providerEventId: existing.providerEventId,
        result: toJsonValue(result),
      },
    });
  }
}

export async function markInboundProviderEventFailed(
  inboundEventId: string,
  errorMessage: string,
) {
  const existing = await prisma.inboundProviderEvent.findUnique({
    where: {
      id: inboundEventId,
    },
    select: {
      id: true,
      eventId: true,
    },
  });

  if (!existing) {
    throw new IntegrationDomainError(
      404,
      "INBOUND_EVENT_NOT_FOUND",
      "Inbound provider event not found.",
    );
  }

  await prisma.inboundProviderEvent.update({
    where: {
      id: existing.id,
    },
    data: {
      status: InboundProviderEventStatus.FAILED,
      errorMessage: truncateText(errorMessage, 1_000),
    },
  });

  if (existing.eventId) {
    await writeAuditEvent({
      action: "integrations.inbound_callback.failed",
      scopeType: ScopeType.EVENT,
      scopeId: existing.eventId,
      targetType: "InboundProviderEvent",
      targetId: existing.id,
      reason: "callback_processing_failure",
      newValue: {
        error: truncateText(errorMessage, 1_000),
      },
    });
  }
}

export async function listInboundProviderEvents(
  eventId: string,
  query: InboundProviderEventListQuery,
) {
  const parsed = parseInboundProviderEventListQuery(query);
  await requireIntegrationReadPermission(eventId, "integrations.inbound_callback.list");
  await loadEventIntegrationContext(eventId);

  const events = await prisma.inboundProviderEvent.findMany({
    where: {
      eventId,
      providerType: parsed.providerType,
      status: parsed.status,
    },
    orderBy: {
      createdAt: "desc",
    },
    take: parsed.take,
    select: {
      id: true,
      providerType: true,
      provider: true,
      providerEventId: true,
      eventType: true,
      status: true,
      createdAt: true,
      processedAt: true,
      errorMessage: true,
    },
  });

  return events.map((event) => toInboundProviderEventListItem(event));
}

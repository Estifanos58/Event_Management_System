import { env } from "@/core/env";
import { runApiWithObservability } from "@/core/observability/http";
import { enforceApiRateLimit } from "@/core/security/rate-limit";
import {
  assertWebhookReplayProtection,
  releaseWebhookReplayProtection,
} from "@/core/security/webhook-replay";
import {
  IntegrationDomainError,
  toIntegrationErrorResponse,
} from "@/domains/integrations/errors";
import {
  ingestInboundProviderCallback,
  markInboundProviderEventFailed,
  markInboundProviderEventProcessed,
} from "@/domains/integrations/service";
import {
  getPaymentProviderAdapter,
  normalizePaymentProviderId,
} from "@/domains/payments/providers/registry";
import { TicketingDomainError, toTicketingErrorResponse } from "@/domains/ticketing/errors";
import { processProviderWebhook } from "@/domains/ticketing/service";

function isTransientWebhookError(error: unknown): boolean {
  if (error instanceof TicketingDomainError || error instanceof IntegrationDomainError) {
    return error.status >= 500;
  }
  return true;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  return runApiWithObservability(request, "payments.provider.webhook", async () => {
    let replayKeyToRelease: string | null = null;

    try {
      const { provider: rawProvider } = await params;
      const providerId = normalizePaymentProviderId(rawProvider);
      const adapter = getPaymentProviderAdapter(providerId);

      const rateLimitResponse = await enforceApiRateLimit(request, {
        namespace: `webhook_${providerId.toLowerCase()}`,
        maxRequests: env.SECURITY_RATE_LIMIT_MAX_REQUESTS,
        windowSeconds: env.SECURITY_RATE_LIMIT_WINDOW_SECONDS,
        keyParts: ["PAYMENT", providerId],
      });

      if (rateLimitResponse) {
        return rateLimitResponse;
      }

      const signature =
        request.headers.get("x-webhook-signature") ??
        request.headers.get("x-chapa-signature") ??
        request.headers.get("chapa-signature") ??
        request.headers.get("x-provider-signature");
      const rawBody = await request.text();

      if (!rawBody || !adapter.verifyWebhookSignature({ rawBody, signature })) {
        return Response.json(
          {
            error: `${adapter.label} webhook signature verification failed.`,
            code: "INVALID_SIGNATURE",
          },
          { status: 401 },
        );
      }

      let body: unknown;
      try {
        body = JSON.parse(rawBody) as unknown;
      } catch {
        return Response.json(
          {
            error: "Webhook request body must be valid JSON.",
            code: "BAD_REQUEST",
          },
          { status: 400 },
        );
      }

      const extracted = adapter.extractWebhookPayload(body);

      const replayGuard = await assertWebhookReplayProtection({
        providerType: "PAYMENT",
        provider: providerId,
        headers: request.headers,
        rawBody,
        signature: signature ?? undefined,
        providerEventId: extracted?.providerEventId,
      });

      if (replayGuard.acquiredLock) {
        replayKeyToRelease = replayGuard.replayCacheKey;
      }

      const ingestResult = await ingestInboundProviderCallback({
        providerType: "PAYMENT",
        provider: providerId,
        signature: signature ?? undefined,
        rawBody,
        payload: body,
        providerEventId: extracted?.providerEventId,
      });

      if (!ingestResult.shouldProcess) {
        replayKeyToRelease = null;
        return Response.json({
          result: {
            idempotent: true,
            inboundEventId: ingestResult.inboundEventId,
            providerEventId: ingestResult.providerEventId,
          },
        });
      }

      let result;

      try {
        result = await processProviderWebhook(providerId, signature, body, {
          rawBody,
          propagateTransientErrors: true,
        });
      } catch (error) {
        await markInboundProviderEventFailed(
          ingestResult.inboundEventId,
          error instanceof Error ? error.message : "Unknown callback processing error.",
        );

        throw error;
      }

      await markInboundProviderEventProcessed(ingestResult.inboundEventId, {
        paymentAttemptId: result.paymentAttemptId,
        orderId: result.orderId,
        status: result.status,
      });

      replayKeyToRelease = null;

      return Response.json({
        result,
      });
    } catch (error) {
      if (replayKeyToRelease && isTransientWebhookError(error)) {
        await releaseWebhookReplayProtection(replayKeyToRelease);
      }

      const integrationResponse = toIntegrationErrorResponse(error);

      if (integrationResponse.status !== 500) {
        return integrationResponse;
      }

      return toTicketingErrorResponse(error);
    }
  });
}

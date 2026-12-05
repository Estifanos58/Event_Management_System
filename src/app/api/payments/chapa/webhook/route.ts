import { env } from "@/core/env";
import { verifyChapaPayloadSignature } from "@/core/chapa/signature";
import { runApiWithObservability } from "@/core/observability/http";
import { enforceApiRateLimit } from "@/core/security/rate-limit";
import { assertWebhookReplayProtection } from "@/core/security/webhook-replay";
import { toIntegrationErrorResponse } from "@/domains/integrations/errors";
import {
  ingestInboundProviderCallback,
  markInboundProviderEventFailed,
  markInboundProviderEventProcessed,
} from "@/domains/integrations/service";
import { getPaymentProviderAdapter } from "@/domains/payments/providers/registry";
import { toTicketingErrorResponse } from "@/domains/ticketing/errors";
import { processChapaWebhook } from "@/domains/ticketing/service";

export async function POST(request: Request) {
  return runApiWithObservability(request, "payments.chapa.webhook", async () => {
    try {
      const rateLimitResponse = await enforceApiRateLimit(request, {
        namespace: "webhook_chapa",
        maxRequests: env.SECURITY_RATE_LIMIT_MAX_REQUESTS,
        windowSeconds: env.SECURITY_RATE_LIMIT_WINDOW_SECONDS,
        keyParts: ["PAYMENT", "CHAPA"],
      });

      if (rateLimitResponse) {
        return rateLimitResponse;
      }

      const signature =
        request.headers.get("x-chapa-signature") ??
        request.headers.get("chapa-signature") ??
        request.headers.get("x-webhook-signature");
      const rawBody = await request.text();

      if (!rawBody || !verifyChapaPayloadSignature({ rawBody, signature })) {
        return Response.json(
          {
            error: "Chapa webhook signature verification failed.",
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

      const adapter = getPaymentProviderAdapter("CHAPA");
      const extracted = adapter.extractWebhookPayload(body);

      await assertWebhookReplayProtection({
        providerType: "PAYMENT",
        provider: "CHAPA",
        headers: request.headers,
        rawBody,
        signature: signature ?? undefined,
        providerEventId: extracted?.providerEventId,
      });

      const ingestResult = await ingestInboundProviderCallback({
        providerType: "PAYMENT",
        provider: "CHAPA",
        signature: signature ?? undefined,
        rawBody,
        payload: body,
        providerEventId: extracted?.providerEventId,
      });

      if (!ingestResult.shouldProcess) {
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
        result = await processChapaWebhook(signature, body, {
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

      return Response.json({
        result,
      });
    } catch (error) {
      const integrationResponse = toIntegrationErrorResponse(error);

      if (integrationResponse.status !== 500) {
        return integrationResponse;
      }

      return toTicketingErrorResponse(error);
    }
  });
}

import { env } from "@/core/env";
import { runApiWithObservability } from "@/core/observability/http";
import { enforceApiRateLimit } from "@/core/security/rate-limit";
import { normalizePaymentProviderId } from "@/domains/payments/providers/registry";
import { toTicketingErrorResponse } from "@/domains/ticketing/errors";
import { processProviderCallback } from "@/domains/ticketing/service";

function extractQueryParams(url: URL) {
  const result: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    if (value.trim()) {
      result[key] = value.trim();
    }
  }
  return result;
}

function parseRawBody(rawBody: string): Record<string, unknown> {
  const trimmed = rawBody.trim();
  if (!trimmed) {
    return {};
  }

  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const params = new URLSearchParams(trimmed);
    const record: Record<string, string> = {};
    for (const [key, value] of params.entries()) {
      if (value.trim()) {
        record[key] = value.trim();
      }
    }
    return record;
  }
}

async function handleProviderCallback(request: Request, rawProvider: string) {
  const providerId = normalizePaymentProviderId(rawProvider);

  const rateLimitResponse = await enforceApiRateLimit(request, {
    namespace: `payment_${providerId.toLowerCase()}_callback`,
    maxRequests: env.SECURITY_RATE_LIMIT_MAX_REQUESTS,
    windowSeconds: env.SECURITY_RATE_LIMIT_WINDOW_SECONDS,
    keyParts: ["PAYMENT", providerId, "CALLBACK"],
  });

  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  const url = new URL(request.url);
  const queryPayload = extractQueryParams(url);

  let bodyPayload: Record<string, unknown> = {};
  if (request.method === "POST") {
    bodyPayload = parseRawBody(await request.text());
  }

  const result = await processProviderCallback(providerId, {
    ...bodyPayload,
    ...queryPayload,
  });

  return Response.json({
    result,
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  return runApiWithObservability(request, "payments.provider.callback.get", async () => {
    try {
      const { provider } = await params;
      return await handleProviderCallback(request, provider);
    } catch (error) {
      return toTicketingErrorResponse(error);
    }
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  return runApiWithObservability(request, "payments.provider.callback.post", async () => {
    try {
      const { provider } = await params;
      return await handleProviderCallback(request, provider);
    } catch (error) {
      return toTicketingErrorResponse(error);
    }
  });
}

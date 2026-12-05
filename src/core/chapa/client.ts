import { env } from "@/core/env";
import type {
  ChapaCancelTransactionResponse,
  ChapaInitializePayload,
  ChapaInitializeResponse,
  ChapaRefundInitiatePayload,
  ChapaRefundInitiateResponse,
  ChapaRefundVerifyResponse,
  ChapaVerifyResponse,
} from "@/core/chapa/types";

export class ChapaApiError extends Error {
  readonly statusCode: number;
  readonly retryable: boolean;
  readonly responseBody?: string;

  constructor(
    message: string,
    options: {
      statusCode: number;
      retryable: boolean;
      responseBody?: string;
    },
  ) {
    super(message);
    this.name = "ChapaApiError";
    this.statusCode = options.statusCode;
    this.retryable = options.retryable;
    this.responseBody = options.responseBody;
  }
}

type ChapaFetchInit = RequestInit & {
  useFormUrlEncoded?: boolean;
  timeoutMs?: number;
};

async function chapaFetch<T>(path: string, init: ChapaFetchInit): Promise<T> {
  const secretKey = process.env.CHAPA_SECRET_KEY?.trim() ?? env.CHAPA_SECRET_KEY;
  if (!secretKey) {
    throw new ChapaApiError("CHAPA_SECRET_KEY is not configured.", {
      statusCode: 503,
      retryable: false,
    });
  }

  const { useFormUrlEncoded, timeoutMs = 15_000, ...requestInit } = init;

  let response: Response;
  try {
    response = await fetch(`${env.CHAPA_BASE_URL}${path}`, {
      ...requestInit,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": useFormUrlEncoded
          ? "application/x-www-form-urlencoded"
          : "application/json",
        ...(requestInit.headers ?? {}),
      },
      cache: "no-store",
      signal: requestInit.signal ?? AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Network error reaching Chapa API.";
    throw new ChapaApiError(`Chapa network failure: ${message}`, {
      statusCode: 503,
      retryable: true,
    });
  }

  if (!response.ok) {
    const failure = await response.text().catch(() => "");
    const retryable = response.status === 429 || response.status >= 500;
    throw new ChapaApiError(
      `Chapa request failed: ${response.status} ${failure}`.trim(),
      {
        statusCode: response.status,
        retryable,
        responseBody: failure,
      },
    );
  }

  return (await response.json()) as T;
}

function toFormEncodedBody(input: ChapaRefundInitiatePayload) {
  const params = new URLSearchParams();

  if (input.reason) {
    params.set("reason", input.reason);
  }

  if (input.amount) {
    params.set("amount", input.amount);
  }

  if (input.reference) {
    params.set("reference", input.reference);
  }

  if (input.meta) {
    Object.entries(input.meta).forEach(([key, value]) => {
      params.set(`meta[${key}]`, value);
    });
  }

  return params.toString();
}

export async function initializeChapaPayment(payload: ChapaInitializePayload) {
  return chapaFetch<ChapaInitializeResponse>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function verifyChapaPayment(transactionRef: string) {
  return chapaFetch<ChapaVerifyResponse>(
    `/transaction/verify/${encodeURIComponent(transactionRef)}`,
    {
      method: "GET",
    },
  );
}

export async function cancelChapaTransaction(transactionRef: string) {
  return chapaFetch<ChapaCancelTransactionResponse>(
    `/transaction/cancel/${encodeURIComponent(transactionRef)}`,
    {
      method: "PUT",
    },
  );
}

export async function initiateChapaRefund(
  transactionRef: string,
  payload: ChapaRefundInitiatePayload,
) {
  return chapaFetch<ChapaRefundInitiateResponse>(
    `/refund/${encodeURIComponent(transactionRef)}`,
    {
      method: "POST",
      body: toFormEncodedBody(payload),
      useFormUrlEncoded: true,
    },
  );
}

export async function verifyChapaRefund(refundReferenceId: string) {
  return chapaFetch<ChapaRefundVerifyResponse>(
    `/refund/${encodeURIComponent(refundReferenceId)}/verify`,
    {
      method: "GET",
    },
  );
}

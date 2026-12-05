import { TicketingDomainError } from "@/domains/ticketing/errors";
import {
  isRecordValue,
  pickNonEmptyString,
  verifyHmacSha256Signature,
  type PaymentProviderAdapter,
} from "@/domains/payments/providers/types";

function getCbeBirrConfig() {
  return {
    merchantId: process.env.CBE_BIRR_MERCHANT_ID?.trim(),
    apiKey: process.env.CBE_BIRR_API_KEY?.trim(),
    webhookSecret: process.env.CBE_BIRR_WEBHOOK_SECRET?.trim(),
    baseUrl: process.env.CBE_BIRR_BASE_URL?.trim(),
  };
}

export const cbeBirrPaymentProvider: PaymentProviderAdapter = {
  id: "CBE_BIRR",
  label: "CBE Birr",
  description: "Commercial Bank of Ethiopia CBE Birr wallet & QR checkout.",
  supportedCurrencies: ["ETB"],
  supportsRefunds: false,
  getMissingEnvKeys() {
    const cfg = getCbeBirrConfig();
    const missing: string[] = [];
    if (!cfg.merchantId) missing.push("CBE_BIRR_MERCHANT_ID");
    if (!cfg.apiKey) missing.push("CBE_BIRR_API_KEY");
    if (!cfg.webhookSecret) missing.push("CBE_BIRR_WEBHOOK_SECRET");
    if (!cfg.baseUrl) missing.push("CBE_BIRR_BASE_URL");
    return missing;
  },
  isConfigured() {
    return this.getMissingEnvKeys().length === 0;
  },
  async initialize(request) {
    if (request.currency.toUpperCase() !== "ETB") {
      throw new TicketingDomainError(
        422,
        "UNPROCESSABLE_TICKETING",
        "CBE Birr only supports ETB currency orders.",
      );
    }

    const missing = this.getMissingEnvKeys();
    if (missing.length > 0) {
      throw new TicketingDomainError(
        503,
        "PROVIDER_NOT_CONFIGURED",
        `CBE Birr is not configured. Missing environment variables: ${missing.join(", ")}.`,
      );
    }

    const cfg = getCbeBirrConfig();
    const response = await fetch(`${cfg.baseUrl!.replace(/\/$/, "")}/payments/initiate`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiKey!}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        merchantId: cfg.merchantId,
        reference: request.txRef,
        amount: request.amountFormatted,
        currency: "ETB",
        callbackUrl: request.callbackUrl,
        returnUrl: request.returnUrl,
        customerPhone: request.customer.phoneNumber,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new TicketingDomainError(
        response.status >= 500 ? 503 : 502,
        "UNPROCESSABLE_TICKETING",
        `CBE Birr initialization failed (${response.status}): ${text}`.trim(),
      );
    }

    const body = (await response.json()) as Record<string, unknown>;
    const data = isRecordValue(body.data) ? body.data : body;
    const checkoutUrl = pickNonEmptyString(data, [
      "checkoutUrl",
      "checkout_url",
      "paymentUrl",
    ]);

    if (!checkoutUrl) {
      throw new TicketingDomainError(
        502,
        "UNPROCESSABLE_TICKETING",
        "CBE Birr did not return a checkout URL.",
      );
    }

    return {
      checkoutUrl,
      providerReference: request.txRef,
      rawResponse: body,
    };
  },
  async verifyTransaction(txRef) {
    const missing = this.getMissingEnvKeys();
    if (missing.length > 0) {
      throw new TicketingDomainError(
        503,
        "PROVIDER_NOT_CONFIGURED",
        `CBE Birr verification unavailable; missing: ${missing.join(", ")}.`,
      );
    }

    const cfg = getCbeBirrConfig();
    const response = await fetch(
      `${cfg.baseUrl!.replace(/\/$/, "")}/payments/verify/${encodeURIComponent(txRef)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${cfg.apiKey!}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      },
    );

    if (!response.ok) {
      throw new TicketingDomainError(
        response.status >= 500 ? 503 : 502,
        "UNPROCESSABLE_TICKETING",
        `CBE Birr verification failed (${response.status}).`,
      );
    }

    const body = (await response.json()) as Record<string, unknown>;
    const data = isRecordValue(body.data) ? body.data : body;
    const status = (pickNonEmptyString(data, ["status"]) ?? "PENDING").toUpperCase();
    const rawAmount = Number(data.amount);

    return {
      verified: true,
      status,
      amount: Number.isFinite(rawAmount) ? rawAmount : undefined,
      currency: pickNonEmptyString(data, ["currency"]) ?? "ETB",
      txRef: pickNonEmptyString(data, ["reference", "tx_ref"]) ?? txRef,
      rawResponse: body,
    };
  },
  verifyWebhookSignature(input) {
    const cfg = getCbeBirrConfig();
    return verifyHmacSha256Signature({
      rawBody: input.rawBody,
      signature: input.signature,
      secret: input.secretOverride ?? cfg.webhookSecret,
    });
  },
  extractWebhookPayload(payload) {
    if (!isRecordValue(payload)) {
      return null;
    }

    const data = isRecordValue(payload.data) ? payload.data : payload;
    const txRef =
      pickNonEmptyString(data, ["reference", "tx_ref", "transactionRef"]) ??
      pickNonEmptyString(payload, ["reference", "tx_ref"]);
    if (!txRef) {
      return null;
    }

    const providerEventId =
      pickNonEmptyString(data, ["id", "transactionId"]) ??
      pickNonEmptyString(payload, ["id", "eventId"]) ??
      txRef;

    return {
      txRef,
      providerEventId,
    };
  },
};

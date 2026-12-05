import { TicketingDomainError } from "@/domains/ticketing/errors";
import {
  isRecordValue,
  pickNonEmptyString,
  verifyHmacSha256Signature,
  type PaymentProviderAdapter,
} from "@/domains/payments/providers/types";

function getSantimPayConfig() {
  return {
    merchantId: process.env.SANTIMPAY_MERCHANT_ID?.trim(),
    apiKey: process.env.SANTIMPAY_API_KEY?.trim(),
    webhookSecret: process.env.SANTIMPAY_WEBHOOK_SECRET?.trim(),
    baseUrl: process.env.SANTIMPAY_BASE_URL?.trim(),
  };
}

export const santimPayPaymentProvider: PaymentProviderAdapter = {
  id: "SANTIMPAY",
  label: "SantimPay",
  description: "SantimPay gateway supporting Telebirr, CBE Birr, and Ethiopian bank wallets.",
  supportedCurrencies: ["ETB"],
  supportsRefunds: false,
  getMissingEnvKeys() {
    const cfg = getSantimPayConfig();
    const missing: string[] = [];
    if (!cfg.merchantId) missing.push("SANTIMPAY_MERCHANT_ID");
    if (!cfg.apiKey) missing.push("SANTIMPAY_API_KEY");
    if (!cfg.webhookSecret) missing.push("SANTIMPAY_WEBHOOK_SECRET");
    if (!cfg.baseUrl) missing.push("SANTIMPAY_BASE_URL");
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
        "SantimPay only supports ETB currency orders.",
      );
    }

    const missing = this.getMissingEnvKeys();
    if (missing.length > 0) {
      throw new TicketingDomainError(
        503,
        "PROVIDER_NOT_CONFIGURED",
        `SantimPay is not configured. Missing environment variables: ${missing.join(", ")}.`,
      );
    }

    const cfg = getSantimPayConfig();
    const response = await fetch(`${cfg.baseUrl!.replace(/\/$/, "")}/gateway/initiate-payment`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.apiKey!}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: request.txRef,
        merchantId: cfg.merchantId,
        amount: Number(request.amountFormatted),
        paymentReason: `Order ${request.orderId}`,
        successRedirectUrl: request.returnUrl,
        failureRedirectUrl: request.returnUrl,
        notifyUrl: request.callbackUrl,
        phoneNumber: request.customer.phoneNumber,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new TicketingDomainError(
        response.status >= 500 ? 503 : 502,
        "UNPROCESSABLE_TICKETING",
        `SantimPay initialization failed (${response.status}): ${text}`.trim(),
      );
    }

    const body = (await response.json()) as Record<string, unknown>;
    const checkoutUrl = pickNonEmptyString(body, ["url", "checkoutUrl", "checkout_url"]);
    if (!checkoutUrl) {
      throw new TicketingDomainError(
        502,
        "UNPROCESSABLE_TICKETING",
        "SantimPay did not return a checkout URL.",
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
        `SantimPay verification unavailable; missing: ${missing.join(", ")}.`,
      );
    }

    const cfg = getSantimPayConfig();
    const response = await fetch(
      `${cfg.baseUrl!.replace(/\/$/, "")}/gateway/transactions/${encodeURIComponent(txRef)}`,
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
        `SantimPay verification failed (${response.status}).`,
      );
    }

    const body = (await response.json()) as Record<string, unknown>;
    const data = isRecordValue(body.data) ? body.data : body;
    const rawStatus = (pickNonEmptyString(data, ["status", "txnStatus"]) ?? "PENDING").toUpperCase();
    const status = rawStatus === "COMPLETED" ? "SUCCESS" : rawStatus;
    const rawAmount = Number(data.amount);

    return {
      verified: true,
      status,
      amount: Number.isFinite(rawAmount) ? rawAmount : undefined,
      currency: pickNonEmptyString(data, ["currency"]) ?? "ETB",
      txRef: pickNonEmptyString(data, ["id", "tx_ref"]) ?? txRef,
      rawResponse: body,
    };
  },
  verifyWebhookSignature(input) {
    const cfg = getSantimPayConfig();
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
      pickNonEmptyString(data, ["id", "tx_ref", "thirdPartyId"]) ??
      pickNonEmptyString(payload, ["id", "tx_ref"]);
    if (!txRef) {
      return null;
    }

    const providerEventId =
      pickNonEmptyString(data, ["txnId", "refId", "id"]) ??
      pickNonEmptyString(payload, ["eventId", "id"]) ??
      txRef;

    return {
      txRef,
      providerEventId,
    };
  },
};

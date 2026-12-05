import crypto from "node:crypto";
import { TicketingDomainError } from "@/domains/ticketing/errors";
import {
  isRecordValue,
  pickNonEmptyString,
  verifyHmacSha256Signature,
  type PaymentProviderAdapter,
} from "@/domains/payments/providers/types";

function getTelebirrConfig() {
  return {
    appId: process.env.TELEBIRR_APP_ID?.trim(),
    appKey: process.env.TELEBIRR_APP_KEY?.trim(),
    merchantCode: process.env.TELEBIRR_MERCHANT_CODE?.trim(),
    webhookSecret: process.env.TELEBIRR_WEBHOOK_SECRET?.trim(),
    baseUrl: process.env.TELEBIRR_BASE_URL?.trim(),
  };
}

export const telebirrPaymentProvider: PaymentProviderAdapter = {
  id: "TELEBIRR",
  label: "Telebirr Direct",
  description: "Ethio Telecom Telebirr H5/WebPay direct merchant checkout.",
  supportedCurrencies: ["ETB"],
  supportsRefunds: false,
  getMissingEnvKeys() {
    const cfg = getTelebirrConfig();
    const missing: string[] = [];
    if (!cfg.appId) missing.push("TELEBIRR_APP_ID");
    if (!cfg.appKey) missing.push("TELEBIRR_APP_KEY");
    if (!cfg.merchantCode) missing.push("TELEBIRR_MERCHANT_CODE");
    if (!cfg.webhookSecret) missing.push("TELEBIRR_WEBHOOK_SECRET");
    if (!cfg.baseUrl) missing.push("TELEBIRR_BASE_URL");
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
        "Telebirr Direct only supports ETB currency orders.",
      );
    }

    const missing = this.getMissingEnvKeys();
    if (missing.length > 0) {
      throw new TicketingDomainError(
        503,
        "PROVIDER_NOT_CONFIGURED",
        `Telebirr Direct is not configured. Missing environment variables: ${missing.join(", ")}.`,
      );
    }

    const cfg = getTelebirrConfig();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = crypto.randomBytes(12).toString("hex");
    const payload = {
      appid: cfg.appId,
      merch_code: cfg.merchantCode,
      merch_order_id: request.txRef,
      total_amount: request.amountFormatted,
      trans_currency: "ETB",
      notify_url: request.callbackUrl,
      redirect_url: request.returnUrl,
      title: `Order ${request.orderId}`,
      timestamp,
      nonce_str: nonce,
    };

    const canonical = Object.keys(payload)
      .sort()
      .map((key) => `${key}=${payload[key as keyof typeof payload] ?? ""}`)
      .join("&");
    const sign = crypto
      .createHmac("sha256", cfg.appKey!)
      .update(canonical)
      .digest("hex");

    const response = await fetch(`${cfg.baseUrl!.replace(/\/$/, "")}/payment/v1/merchant/preOrder`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-APP-Key": cfg.appId!,
      },
      body: JSON.stringify({
        timestamp,
        nonce_str: nonce,
        method: "payment.preorder",
        version: "1.0",
        biz_content: payload,
        sign,
        sign_type: "SHA256withHMAC",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new TicketingDomainError(
        response.status >= 500 ? 503 : 502,
        "UNPROCESSABLE_TICKETING",
        `Telebirr initialization failed (${response.status}): ${errorText}`.trim(),
      );
    }

    const body = (await response.json()) as Record<string, unknown>;
    const bizContent = isRecordValue(body.biz_content) ? body.biz_content : body;
    const checkoutUrl = pickNonEmptyString(bizContent, [
      "toPayUrl",
      "checkout_url",
      "redirect_url",
      "paymentUrl",
    ]);

    if (!checkoutUrl) {
      throw new TicketingDomainError(
        502,
        "UNPROCESSABLE_TICKETING",
        "Telebirr did not return a checkout URL.",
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
        `Telebirr verification unavailable; missing: ${missing.join(", ")}.`,
      );
    }

    const cfg = getTelebirrConfig();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = crypto.randomBytes(12).toString("hex");
    const sign = crypto
      .createHmac("sha256", cfg.appKey!)
      .update(`appid=${cfg.appId}&merch_order_id=${txRef}&nonce_str=${nonce}&timestamp=${timestamp}`)
      .digest("hex");

    const response = await fetch(`${cfg.baseUrl!.replace(/\/$/, "")}/payment/v1/merchant/queryOrder`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-APP-Key": cfg.appId!,
      },
      body: JSON.stringify({
        timestamp,
        nonce_str: nonce,
        method: "payment.queryorder",
        version: "1.0",
        biz_content: {
          appid: cfg.appId,
          merch_code: cfg.merchantCode,
          merch_order_id: txRef,
        },
        sign,
        sign_type: "SHA256withHMAC",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      throw new TicketingDomainError(
        response.status >= 500 ? 503 : 502,
        "UNPROCESSABLE_TICKETING",
        `Telebirr order verification failed (${response.status}).`,
      );
    }

    const body = (await response.json()) as Record<string, unknown>;
    const bizContent = isRecordValue(body.biz_content) ? body.biz_content : body;
    const rawStatus = (
      pickNonEmptyString(bizContent, ["order_status", "trade_status", "status"]) ?? "PENDING"
    ).toUpperCase();
    const mappedStatus =
      rawStatus === "PAY_SUCCESS" || rawStatus === "COMPLETED" ? "SUCCESS" : rawStatus;
    const rawAmount = Number(bizContent.total_amount ?? bizContent.amount);

    return {
      verified: true,
      status: mappedStatus,
      amount: Number.isFinite(rawAmount) ? rawAmount : undefined,
      currency: pickNonEmptyString(bizContent, ["trans_currency", "currency"]) ?? "ETB",
      txRef: pickNonEmptyString(bizContent, ["merch_order_id", "tx_ref"]) ?? txRef,
      rawResponse: body,
    };
  },
  verifyWebhookSignature(input) {
    const cfg = getTelebirrConfig();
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

    const nested = isRecordValue(payload.biz_content)
      ? payload.biz_content
      : isRecordValue(payload.data)
        ? payload.data
        : payload;

    const txRef =
      pickNonEmptyString(nested, ["merch_order_id", "tx_ref", "orderReference"]) ??
      pickNonEmptyString(payload, ["merch_order_id", "tx_ref"]);
    if (!txRef) {
      return null;
    }

    const providerEventId =
      pickNonEmptyString(nested, ["payment_order_id", "trade_no", "id"]) ??
      pickNonEmptyString(payload, ["id", "eventId"]) ??
      txRef;

    return {
      txRef,
      providerEventId,
    };
  },
};

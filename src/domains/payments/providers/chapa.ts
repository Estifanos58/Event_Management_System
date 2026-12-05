import {
  cancelChapaTransaction,
  initializeChapaPayment,
  initiateChapaRefund,
  verifyChapaPayment,
  verifyChapaRefund,
} from "@/core/chapa/client";
import { verifyChapaPayloadSignature } from "@/core/chapa/signature";
import { toChapaCallbackInput } from "@/domains/ticketing/schemas";
import { TicketingDomainError } from "@/domains/ticketing/errors";
import type { PaymentProviderAdapter } from "@/domains/payments/providers/types";

export const chapaPaymentProvider: PaymentProviderAdapter = {
  id: "CHAPA",
  label: "Chapa",
  description: "Cards, Telebirr, CBE Birr, Amole & Ethiopian bank transfers via Chapa.",
  supportedCurrencies: ["ETB", "USD"],
  supportsRefunds: true,
  getMissingEnvKeys() {
    const missing: string[] = [];
    if (!process.env.CHAPA_SECRET_KEY?.trim()) {
      missing.push("CHAPA_SECRET_KEY");
    }
    if (!process.env.CHAPA_WEBHOOK_SECRET?.trim()) {
      missing.push("CHAPA_WEBHOOK_SECRET");
    }
    return missing;
  },
  isConfigured() {
    return Boolean(process.env.CHAPA_SECRET_KEY?.trim());
  },
  async initialize(request) {
    const response = await initializeChapaPayment({
      amount: request.amountFormatted,
      currency: request.currency,
      tx_ref: request.txRef,
      callback_url: request.callbackUrl,
      return_url: request.returnUrl,
      customization: {
        title: "Ticket Purchase",
        description: `Order ${request.orderId}`,
      },
      customer: {
        email: request.customer.email,
        firstName: request.customer.firstName,
        lastName: request.customer.lastName,
        phoneNumber: request.customer.phoneNumber,
      },
    });

    if (response.status !== "success" || !response.data?.checkout_url) {
      throw new TicketingDomainError(
        502,
        "UNPROCESSABLE_TICKETING",
        response.message || "Failed to initialize payment with Chapa.",
      );
    }

    return {
      checkoutUrl: response.data.checkout_url,
      providerReference: request.txRef,
      rawResponse: response,
    };
  },
  async verifyTransaction(txRef) {
    const verified = await verifyChapaPayment(txRef);
    if (verified.status !== "success" || !verified.data) {
      return {
        verified: false,
        status: "PROCESSING",
        rawResponse: verified,
      };
    }

    const parsedAmount = Number(verified.data.amount);
    return {
      verified: true,
      status: (verified.data.status ?? "").toUpperCase(),
      amount: Number.isFinite(parsedAmount) ? parsedAmount : undefined,
      currency: verified.data.currency,
      txRef: verified.data.tx_ref,
      rawResponse: verified,
    };
  },
  verifyWebhookSignature(input) {
    return verifyChapaPayloadSignature(input);
  },
  extractWebhookPayload(payload) {
    try {
      const parsed = toChapaCallbackInput(payload);
      return {
        txRef: parsed.txRef,
        providerEventId: parsed.providerEventId ?? parsed.txRef,
      };
    } catch {
      return null;
    }
  },
  async initiateRefund(request) {
    const initiated = await initiateChapaRefund(request.txRef, {
      reason: request.reason,
      amount: request.amountFormatted,
      reference: request.refundReference,
      meta: request.meta,
    });

    if (initiated.status !== "success") {
      return {
        initiated: false,
        rawResponse: initiated,
      };
    }

    return {
      initiated: true,
      providerRefundReference: initiated.data?.ref_id?.trim() || undefined,
      providerStatus: initiated.data?.status?.trim() || undefined,
      rawResponse: initiated,
    };
  },
  async verifyRefund(refundReferenceId) {
    const verified = await verifyChapaRefund(refundReferenceId);
    return {
      verified: verified.status === "success" && Boolean(verified.data),
      providerStatus: verified.data?.status?.trim() || undefined,
      rawResponse: verified,
    };
  },
  async cancelTransaction(txRef) {
    const cancelled = await cancelChapaTransaction(txRef);
    return {
      cancelled: cancelled.status === "success",
      rawResponse: cancelled,
    };
  },
};

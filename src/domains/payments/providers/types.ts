import crypto from "node:crypto";

export const ETHIOPIAN_PAYMENT_PROVIDERS = [
  "CHAPA",
  "TELEBIRR",
  "CBE_BIRR",
  "SANTIMPAY",
] as const;

export type PaymentProviderId = (typeof ETHIOPIAN_PAYMENT_PROVIDERS)[number];

export type PaymentProviderAvailability = {
  id: PaymentProviderId;
  label: string;
  description: string;
  supportedCurrencies: string[];
  configured: boolean;
  missingEnvKeys: string[];
  supportsRefunds: boolean;
};

export type ProviderInitRequest = {
  orderId: string;
  txRef: string;
  amountFormatted: string;
  currency: string;
  callbackUrl: string;
  returnUrl: string;
  customer: {
    email: string;
    firstName: string;
    lastName: string;
    phoneNumber?: string;
  };
};

export type ProviderInitResult = {
  checkoutUrl: string;
  providerReference: string;
  rawResponse?: unknown;
};

export type ProviderVerifyResult = {
  verified: boolean;
  status: string;
  amount?: number;
  currency?: string;
  txRef?: string;
  rawResponse?: unknown;
};

export type ProviderRefundRequest = {
  txRef: string;
  refundReference: string;
  amountFormatted: string;
  reason: string;
  meta?: Record<string, string>;
};

export type ProviderRefundResult = {
  initiated: boolean;
  providerRefundReference?: string;
  providerStatus?: string;
  rawResponse?: unknown;
};

export type PaymentProviderAdapter = {
  id: PaymentProviderId;
  label: string;
  description: string;
  supportedCurrencies: string[];
  supportsRefunds: boolean;
  getMissingEnvKeys: () => string[];
  isConfigured: () => boolean;
  initialize: (request: ProviderInitRequest) => Promise<ProviderInitResult>;
  verifyTransaction: (txRef: string) => Promise<ProviderVerifyResult>;
  verifyWebhookSignature: (input: {
    rawBody: string;
    signature: string | null | undefined;
    secretOverride?: string;
  }) => boolean;
  extractWebhookPayload: (payload: unknown) => {
    txRef: string;
    providerEventId: string;
  } | null;
  initiateRefund?: (request: ProviderRefundRequest) => Promise<ProviderRefundResult>;
  verifyRefund?: (refundReferenceId: string) => Promise<{
    verified: boolean;
    providerStatus?: string;
    rawResponse?: unknown;
  }>;
  cancelTransaction?: (txRef: string) => Promise<{
    cancelled: boolean;
    rawResponse?: unknown;
  }>;
};

export function verifyHmacSha256Signature(input: {
  rawBody: string;
  signature: string | null | undefined;
  secret: string | undefined;
}): boolean {
  const secret = input.secret?.trim();
  const signature = input.signature?.trim();

  if (!secret || !signature) {
    return false;
  }

  const normalized = signature.toLowerCase().startsWith("sha256=")
    ? signature.slice("sha256=".length).toLowerCase()
    : signature.toLowerCase();

  if (!/^[a-f0-9]+$/.test(normalized)) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(input.rawBody)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "hex");
  const providedBuf = Buffer.from(normalized, "hex");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function isRecordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function pickNonEmptyString(
  record: Record<string, unknown>,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
  }
  return undefined;
}

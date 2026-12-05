import { PaymentAttemptStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import type { ChapaCallbackPayload } from "@/core/chapa/types";
import { TicketingDomainError } from "@/domains/ticketing/errors";
import type {
  ChapaCallbackInput,
  CheckoutInput,
  ClaimWaitlistInput,
  CreateReservationInput,
  InitializePaymentInput,
  JoinWaitlistInput,
  RetryPaymentInput,
  TicketCancellationInput,
  TicketTransferRequestInput,
  TicketTransferResponseInput,
} from "@/domains/ticketing/types";

export const DEFAULT_RESERVATION_TTL_MINUTES = 15;

export const reservationSchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "Reservation idempotency key must contain at least 8 characters.")
    .max(120, "Reservation idempotency key cannot exceed 120 characters."),
  source: z
    .string()
    .trim()
    .max(80, "Reservation source cannot exceed 80 characters.")
    .optional(),
  ttlMinutes: z.coerce
    .number()
    .int("Reservation TTL must be an integer.")
    .min(1, "Reservation TTL must be at least 1 minute.")
    .max(120, "Reservation TTL cannot exceed 120 minutes.")
    .optional(),
  items: z
    .array(
      z.object({
        ticketClassId: z.string().trim().min(1, "Ticket class id is required."),
        quantity: z.coerce
          .number()
          .int("Reservation quantity must be an integer.")
          .min(1, "Reservation quantity must be at least 1."),
        accessCode: z
          .string()
          .trim()
          .max(64, "Access code cannot exceed 64 characters.")
          .optional(),
      }),
    )
    .min(1, "At least one ticket class item is required.")
    .max(20, "Reservation cannot include more than 20 line items."),
});

export const waitlistJoinSchema = z.object({
  ticketClassId: z.string().trim().min(1, "Ticket class id is required."),
});

export const waitlistClaimSchema = z.object({
  ticketClassId: z.string().trim().min(1, "Ticket class id is required."),
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "Claim idempotency key must contain at least 8 characters.")
    .max(120, "Claim idempotency key cannot exceed 120 characters."),
});

export const checkoutSchema = z.object({
  buyer: z.object({
    name: z
      .string()
      .trim()
      .min(2, "Buyer name must contain at least 2 characters.")
      .max(120, "Buyer name cannot exceed 120 characters."),
    email: z.email("Buyer email must be a valid email address."),
    phoneNumber: z
      .string()
      .trim()
      .max(40, "Buyer phone number cannot exceed 40 characters.")
      .optional(),
  }),
  attendees: z.array(
    z.object({
      ticketClassId: z.string().trim().min(1, "Ticket class id is required."),
      attendeeUserId: z.string().trim().optional(),
      attendeeEmail: z.string().trim().optional(),
      attendeeName: z.string().trim().optional(),
    }),
  ),
  customFields: z.unknown().optional(),
  promoCode: z
    .string()
    .trim()
    .max(40, "Promo code cannot exceed 40 characters.")
    .optional(),
  referralCode: z
    .string()
    .trim()
    .max(40, "Referral code cannot exceed 40 characters.")
    .optional(),
  invoiceRequested: z.boolean().optional(),
  checkoutSessionFingerprint: z
    .string()
    .trim()
    .max(120, "Checkout session fingerprint cannot exceed 120 characters.")
    .optional(),
  allowDuplicatePurchase: z.boolean().optional(),
});

const paymentProviderSchema = z
  .enum(["CHAPA", "TELEBIRR", "CBE_BIRR", "SANTIMPAY"])
  .optional();

export const initPaymentSchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "Payment idempotency key must contain at least 8 characters.")
    .max(120, "Payment idempotency key cannot exceed 120 characters."),
  provider: paymentProviderSchema,
  returnUrl: z.url("Return URL must be a valid URL.").optional(),
  callbackUrl: z.url("Callback URL must be a valid URL.").optional(),
});

export const retryPaymentSchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "Payment retry idempotency key must contain at least 8 characters.")
    .max(120, "Payment retry idempotency key cannot exceed 120 characters."),
  provider: paymentProviderSchema,
  returnUrl: z.url("Return URL must be a valid URL.").optional(),
});

export const transferRequestSchema = z.object({
  toUserEmail: z.email("Transfer target email must be a valid email address."),
  expiresInHours: z.coerce
    .number()
    .int("Transfer expiry must be an integer number of hours.")
    .min(1, "Transfer expiry must be at least 1 hour.")
    .max(168, "Transfer expiry cannot exceed 168 hours.")
    .optional(),
  reason: z
    .string()
    .trim()
    .max(240, "Transfer reason cannot exceed 240 characters.")
    .optional(),
});

export const transferResponseSchema = z.object({
  action: z.enum(["ACCEPT", "REJECT"]),
  reason: z
    .string()
    .trim()
    .max(240, "Transfer response reason cannot exceed 240 characters.")
    .optional(),
});

export const cancellationSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(240, "Cancellation reason cannot exceed 240 characters.")
    .optional(),
});

export function now() {
  return new Date();
}

export function computeExpiresAt(ttlMinutes?: number) {
  const ttl = ttlMinutes ?? DEFAULT_RESERVATION_TTL_MINUTES;
  return new Date(Date.now() + ttl * 60_000);
}

export function normalizeOptionalText(value?: string): string | undefined {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

export function orderCurrencyUpper(currency: string): string {
  return currency.trim().toUpperCase();
}

export function isSuccessfulPaymentStatus(status: string): boolean {
  return ["SUCCESS", "CAPTURED", "PAID"].includes(status);
}

export function isFailedPaymentStatus(status: string): boolean {
  return ["FAILED", "CANCELLED", "REVERSED", "EXPIRED", "ERROR"].includes(status);
}

export function isPendingPaymentStatus(status: string): boolean {
  return ["PENDING", "PROCESSING", "INITIATED"].includes(status);
}

export const ACTIVE_PAYMENT_ATTEMPT_STATUSES: PaymentAttemptStatus[] = [
  PaymentAttemptStatus.INITIATED,
  PaymentAttemptStatus.PROCESSING,
  PaymentAttemptStatus.REQUIRES_ACTION,
  PaymentAttemptStatus.AUTHORIZED,
];

export const TERMINAL_PAYMENT_ATTEMPT_STATUSES: PaymentAttemptStatus[] = [
  PaymentAttemptStatus.CAPTURED,
  PaymentAttemptStatus.FAILED,
  PaymentAttemptStatus.VOIDED,
  PaymentAttemptStatus.REFUNDED,
];

export function isActivePaymentAttemptStatus(status: PaymentAttemptStatus): boolean {
  return ACTIVE_PAYMENT_ATTEMPT_STATUSES.includes(status);
}

export function isTerminalPaymentAttemptStatus(status: PaymentAttemptStatus): boolean {
  return TERMINAL_PAYMENT_ATTEMPT_STATUSES.includes(status);
}

export function normalizeProviderEventId(value?: string | null) {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

export function toChapaCallbackInput(payload: unknown): ChapaCallbackInput {
  const body = payload as ChapaCallbackPayload;
  const data = body?.data;

  const txRef =
    normalizeProviderEventId(data?.tx_ref) ??
    normalizeProviderEventId(body?.tx_ref) ??
    normalizeProviderEventId(body?.trx_ref);

  if (!txRef) {
    throw new TicketingDomainError(
      400,
      "BAD_REQUEST",
      "Callback payload is missing tx_ref/trx_ref.",
    );
  }

  const providerEventId =
    normalizeProviderEventId(data?.id) ??
    normalizeProviderEventId(data?.ref_id) ??
    normalizeProviderEventId(body?.ref_id) ??
    normalizeProviderEventId(body?.reference) ??
    txRef;

  return {
    txRef,
    providerEventId,
    payload,
  };
}

export function toCurrencyAmount(value: Prisma.Decimal): number {
  return Number(value.toString());
}

export function parseOptionalJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) {
      return undefined;
    }

    try {
      return JSON.parse(trimmed) as Prisma.InputJsonValue;
    } catch {
      throw new TicketingDomainError(
        400,
        "BAD_REQUEST",
        "JSON payload fields must contain valid JSON.",
      );
    }
  }

  if (typeof value === "object") {
    return value as Prisma.InputJsonValue;
  }

  throw new TicketingDomainError(
    400,
    "BAD_REQUEST",
    "JSON payload fields must be objects or arrays.",
  );
}

export function parseCreateReservationInput(payload: unknown): CreateReservationInput {
  const parsed = reservationSchema.parse(payload);

  return {
    idempotencyKey: parsed.idempotencyKey,
    source: normalizeOptionalText(parsed.source),
    ttlMinutes: parsed.ttlMinutes,
    items: parsed.items.map((item) => ({
      ticketClassId: item.ticketClassId,
      quantity: item.quantity,
      accessCode: normalizeOptionalText(item.accessCode),
    })),
  };
}

export function parseJoinWaitlistInput(payload: unknown): JoinWaitlistInput {
  const parsed = waitlistJoinSchema.parse(payload);

  return {
    ticketClassId: parsed.ticketClassId,
  };
}

export function parseClaimWaitlistInput(payload: unknown): ClaimWaitlistInput {
  const parsed = waitlistClaimSchema.parse(payload);

  return {
    ticketClassId: parsed.ticketClassId,
    idempotencyKey: parsed.idempotencyKey,
  };
}

export function parseCheckoutInput(payload: unknown): CheckoutInput {
  const parsed = checkoutSchema.parse(payload);

  return {
    buyer: {
      name: parsed.buyer.name,
      email: parsed.buyer.email,
      phoneNumber: normalizeOptionalText(parsed.buyer.phoneNumber),
    },
    attendees: parsed.attendees,
    customFields: parseOptionalJson(parsed.customFields),
    promoCode: normalizeOptionalText(parsed.promoCode),
    referralCode: normalizeOptionalText(parsed.referralCode),
    invoiceRequested: parsed.invoiceRequested ?? false,
    checkoutSessionFingerprint: normalizeOptionalText(parsed.checkoutSessionFingerprint),
    allowDuplicatePurchase: parsed.allowDuplicatePurchase ?? false,
  };
}

export function parseInitializePaymentInput(payload: unknown): InitializePaymentInput {
  const parsed = initPaymentSchema.parse(payload);

  return {
    idempotencyKey: parsed.idempotencyKey,
    provider: parsed.provider,
    returnUrl: normalizeOptionalText(parsed.returnUrl),
    callbackUrl: normalizeOptionalText(parsed.callbackUrl),
  };
}

export function parseRetryPaymentInput(payload: unknown): RetryPaymentInput {
  const parsed = retryPaymentSchema.parse(payload);

  return {
    idempotencyKey: parsed.idempotencyKey,
    provider: parsed.provider,
    returnUrl: normalizeOptionalText(parsed.returnUrl),
  };
}

export function parseTicketTransferRequestInput(
  payload: unknown,
): TicketTransferRequestInput {
  const parsed = transferRequestSchema.parse(payload);

  return {
    toUserEmail: parsed.toUserEmail,
    expiresInHours: parsed.expiresInHours,
    reason: normalizeOptionalText(parsed.reason),
  };
}

export function parseTicketTransferResponseInput(
  payload: unknown,
): TicketTransferResponseInput {
  const parsed = transferResponseSchema.parse(payload);

  return {
    action: parsed.action,
    reason: normalizeOptionalText(parsed.reason),
  };
}

export function parseTicketCancellationInput(
  payload: unknown,
): TicketCancellationInput {
  const parsed = cancellationSchema.parse(payload);

  return {
    reason: normalizeOptionalText(parsed.reason),
  };
}

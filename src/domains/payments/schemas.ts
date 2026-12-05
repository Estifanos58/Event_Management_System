import {
  PayoutStatus,
  Prisma,
  RefundStatus,
  RiskSeverity,
  RiskStatus,
  ScopeType,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import {
  createAccessContext,
  requirePermission,
} from "@/domains/identity/guards";
import type {
  CreateSettlementInput,
  ExecuteOrderRefundInput,
  FinancialReconciliationReportInput,
  RecordPaymentDisputeInput,
  SchedulePayoutInput,
  TransitionPayoutInput,
  UpdatePaymentDisputeWorkflowInput,
} from "@/domains/payments/types";
import { TicketingDomainError } from "@/domains/ticketing/errors";

export const EPSILON = 0.009;

const currencySchema = z
  .string()
  .trim()
  .min(3, "Currency code must be at least 3 characters.")
  .max(6, "Currency code cannot exceed 6 characters.")
  .transform((value) => value.toUpperCase());

export const createSettlementInputSchema = z.object({
  periodStart: z.coerce.date().optional(),
  periodEnd: z.coerce.date().optional(),
  processorFeeRateBps: z.coerce
    .number()
    .int("Processor fee rate must be an integer basis points value.")
    .min(0, "Processor fee rate cannot be negative.")
    .max(2_000, "Processor fee rate cannot exceed 2000 bps.")
    .optional(),
  currency: currencySchema.optional(),
});

export const schedulePayoutInputSchema = z.object({
  settlementIds: z
    .array(z.string().trim().min(1, "Settlement id is required."))
    .min(1, "At least one settlement id is required.")
    .max(500, "Cannot schedule more than 500 settlements per payout.")
    .optional(),
  reference: z
    .string()
    .trim()
    .max(120, "Payout reference cannot exceed 120 characters.")
    .optional(),
});

export const transitionPayoutInputSchema = z.object({
  nextStatus: z.enum([PayoutStatus.IN_TRANSIT, PayoutStatus.SETTLED, PayoutStatus.FAILED]),
  reference: z
    .string()
    .trim()
    .max(120, "Payout reference cannot exceed 120 characters.")
    .optional(),
  reason: z
    .string()
    .trim()
    .max(240, "Payout transition reason cannot exceed 240 characters.")
    .optional(),
});

export const executeRefundInputSchema = z
  .object({
    amount: z.coerce
      .number()
      .positive("Refund amount must be greater than zero.")
      .max(1_000_000_000, "Refund amount is too large.")
      .optional(),
    reason: z
      .string()
      .trim()
      .min(4, "Refund reason must contain at least 4 characters.")
      .max(240, "Refund reason cannot exceed 240 characters."),
    overridePolicy: z.boolean().optional(),
    overrideReasonCode: z
      .string()
      .trim()
      .max(80, "Override reason code cannot exceed 80 characters.")
      .optional(),
  })
  .refine(
    (payload) => !payload.overridePolicy || Boolean(payload.overrideReasonCode?.trim()),
    {
      message: "Override reason code is required when overridePolicy is enabled.",
      path: ["overrideReasonCode"],
    },
  );

export const recordPaymentDisputeInputSchema = z.object({
  paymentAttemptId: z.string().trim().min(1, "Payment attempt id is required.").optional(),
  reason: z
    .string()
    .trim()
    .min(4, "Dispute reason must contain at least 4 characters.")
    .max(500, "Dispute reason cannot exceed 500 characters."),
  severity: z.enum(RiskSeverity).optional(),
  restrictTicketAccess: z.boolean().optional(),
  evidence: z.unknown().optional(),
});

export const updatePaymentDisputeWorkflowInputSchema = z.object({
  nextStatus: z.enum(RiskStatus),
  reason: z
    .string()
    .trim()
    .max(240, "Dispute workflow reason cannot exceed 240 characters.")
    .optional(),
});

export const financialReconciliationReportInputSchema = z.object({
  periodStart: z.coerce.date().optional(),
  periodEnd: z.coerce.date().optional(),
  currency: currencySchema.optional(),
});

export const payoutTransitionMap: Record<PayoutStatus, PayoutStatus[]> = {
  [PayoutStatus.SCHEDULED]: [PayoutStatus.IN_TRANSIT, PayoutStatus.SETTLED, PayoutStatus.FAILED],
  [PayoutStatus.IN_TRANSIT]: [PayoutStatus.SETTLED, PayoutStatus.FAILED],
  [PayoutStatus.SETTLED]: [],
  [PayoutStatus.FAILED]: [],
};

export const disputeTransitionMap: Record<RiskStatus, RiskStatus[]> = {
  [RiskStatus.OPEN]: [RiskStatus.INVESTIGATING, RiskStatus.CLOSED],
  [RiskStatus.INVESTIGATING]: [RiskStatus.MITIGATED, RiskStatus.CLOSED],
  [RiskStatus.MITIGATED]: [RiskStatus.CLOSED],
  [RiskStatus.CLOSED]: [],
};

export function now() {
  return new Date();
}

export function normalizeOptionalText(value?: string): string | undefined {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

export function toDecimalNumber(value: Prisma.Decimal | number | null | undefined): number {
  if (value === null || value === undefined) {
    return 0;
  }

  if (typeof value === "number") {
    return value;
  }

  return Number(value.toString());
}

export function roundCurrency(amount: number) {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function mapChapaRefundStatus(status?: string): RefundStatus {
  const normalized = status?.trim().toLowerCase();

  if (!normalized || normalized === "initiated" || normalized === "processing") {
    return RefundStatus.PROCESSING;
  }

  if (normalized === "refunded") {
    return RefundStatus.COMPLETED;
  }

  if (normalized === "reversed" || normalized === "failed" || normalized === "cancelled") {
    return RefundStatus.FAILED;
  }

  return RefundStatus.PROCESSING;
}

export function buildRefundProviderReference(refundId: string) {
  return `refund-${refundId}`;
}

export function assertValidPeriod(periodStart: Date, periodEnd: Date) {
  if (periodStart.getTime() >= periodEnd.getTime()) {
    throw new TicketingDomainError(
      422,
      "UNPROCESSABLE_TICKETING",
      "Financial period end must be after period start.",
    );
  }
}

export async function requireFinancePermission(
  eventId: string,
  action: string,
  highRisk = false,
) {
  return requirePermission({
    context: createAccessContext(ScopeType.EVENT, eventId),
    permission: "finance.manage",
    action,
    targetType: "Event",
    targetId: eventId,
    highRisk,
  });
}

export async function loadEventFinanceContext(eventId: string) {
  const event = await prisma.event.findUnique({
    where: {
      id: eventId,
    },
    select: {
      id: true,
      orgId: true,
      title: true,
      status: true,
      startAt: true,
      endAt: true,
      organization: {
        select: {
          defaultCurrency: true,
        },
      },
    },
  });

  if (!event) {
    throw new TicketingDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  return event;
}

export async function lockOrderRowForFinance(
  tx: Prisma.TransactionClient,
  orderId: string,
) {
  await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
}

export function parseCreateSettlementInput(payload: unknown): CreateSettlementInput {
  const parsed = createSettlementInputSchema.parse(payload);

  return {
    periodStart: parsed.periodStart,
    periodEnd: parsed.periodEnd,
    processorFeeRateBps: parsed.processorFeeRateBps,
    currency: parsed.currency,
  };
}

export function parseSchedulePayoutInput(payload: unknown): SchedulePayoutInput {
  const parsed = schedulePayoutInputSchema.parse(payload);

  return {
    settlementIds: parsed.settlementIds,
    reference: normalizeOptionalText(parsed.reference),
  };
}

export function parseTransitionPayoutInput(payload: unknown): TransitionPayoutInput {
  const parsed = transitionPayoutInputSchema.parse(payload);

  return {
    nextStatus: parsed.nextStatus,
    reference: normalizeOptionalText(parsed.reference),
    reason: normalizeOptionalText(parsed.reason),
  };
}

export function parseExecuteOrderRefundInput(payload: unknown): ExecuteOrderRefundInput {
  const parsed = executeRefundInputSchema.parse(payload);

  return {
    amount: parsed.amount,
    reason: parsed.reason,
    overridePolicy: parsed.overridePolicy ?? false,
    overrideReasonCode: normalizeOptionalText(parsed.overrideReasonCode),
  };
}

export function parseRecordPaymentDisputeInput(payload: unknown): RecordPaymentDisputeInput {
  const parsed = recordPaymentDisputeInputSchema.parse(payload);

  return {
    paymentAttemptId: normalizeOptionalText(parsed.paymentAttemptId),
    reason: parsed.reason,
    severity: parsed.severity ?? RiskSeverity.HIGH,
    restrictTicketAccess: parsed.restrictTicketAccess ?? false,
    evidence: parsed.evidence,
  };
}

export function parseUpdatePaymentDisputeWorkflowInput(
  payload: unknown,
): UpdatePaymentDisputeWorkflowInput {
  const parsed = updatePaymentDisputeWorkflowInputSchema.parse(payload);

  return {
    nextStatus: parsed.nextStatus,
    reason: normalizeOptionalText(parsed.reason),
  };
}

export function parseFinancialReconciliationReportInput(
  payload: unknown,
): FinancialReconciliationReportInput {
  const parsed = financialReconciliationReportInputSchema.parse(payload);

  return {
    periodStart: parsed.periodStart,
    periodEnd: parsed.periodEnd,
    currency: parsed.currency,
  };
}

import {
  NotificationType,
  RiskSeverity,
  RiskStatus,
  ScopeType,
  TicketStatus,
} from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { prisma } from "@/core/db/prisma";
import { env } from "@/core/env";
import { enqueueSystemNotification } from "@/domains/notifications/service";
import {
  disputeTransitionMap,
  loadEventFinanceContext,
  parseRecordPaymentDisputeInput,
  parseUpdatePaymentDisputeWorkflowInput,
  requireFinancePermission,
} from "@/domains/payments/schemas";
import type {
  RecordPaymentDisputeInput,
  UpdatePaymentDisputeWorkflowInput,
} from "@/domains/payments/types";
import { TicketingDomainError } from "@/domains/ticketing/errors";

export async function recordPaymentDispute(
  eventId: string,
  orderId: string,
  input: RecordPaymentDisputeInput,
) {
  const parsedInput = parseRecordPaymentDisputeInput(input);
  const { session } = await requireFinancePermission(
    eventId,
    "finance.dispute.record",
    parsedInput.restrictTicketAccess,
  );
  const event = await loadEventFinanceContext(eventId);

  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      eventId,
    },
    select: {
      id: true,
      buyerUserId: true,
      paymentAttempts: {
        orderBy: {
          createdAt: "desc",
        },
        select: {
          id: true,
          status: true,
          provider: true,
          providerReference: true,
        },
      },
    },
  });

  if (!order) {
    throw new TicketingDomainError(404, "RESERVATION_NOT_FOUND", "Order not found.");
  }

  const paymentAttempt = parsedInput.paymentAttemptId
    ? order.paymentAttempts.find((attempt) => attempt.id === parsedInput.paymentAttemptId)
    : order.paymentAttempts[0];

  if (!paymentAttempt) {
    throw new TicketingDomainError(
      422,
      "UNPROCESSABLE_TICKETING",
      "A related payment attempt is required to record a dispute.",
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    const riskCase = await tx.riskCase.create({
      data: {
        scopeType: ScopeType.EVENT,
        scopeId: eventId,
        source: "PAYMENT_DISPUTE",
        severity: parsedInput.severity ?? RiskSeverity.HIGH,
        status: RiskStatus.OPEN,
        eventId,
        organizationId: event.orgId,
        createdBy: session.user.id,
      },
    });

    let restrictedTicketCount = 0;

    if (parsedInput.restrictTicketAccess) {
      const updateResult = await tx.ticket.updateMany({
        where: {
          orderId,
          status: TicketStatus.VALID,
        },
        data: {
          status: TicketStatus.VOID,
        },
      });

      restrictedTicketCount = updateResult.count;
    }

    return {
      riskCase,
      restrictedTicketCount,
    };
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "finance.dispute.recorded",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "RiskCase",
    targetId: result.riskCase.id,
    reason: parsedInput.reason,
    newValue: {
      source: "PAYMENT_DISPUTE",
      orderId,
      paymentAttemptId: paymentAttempt.id,
      paymentAttemptStatus: paymentAttempt.status,
      severity: parsedInput.severity,
      restrictTicketAccess: parsedInput.restrictTicketAccess,
      restrictedTicketCount: result.restrictedTicketCount,
      evidence: parsedInput.evidence,
    },
  });

  if (parsedInput.restrictTicketAccess && result.restrictedTicketCount > 0) {
    void enqueueSystemNotification({
      eventId,
      userIds: [order.buyerUserId],
      type: NotificationType.USER_RESTRICTED,
      subject: `Ticket access restricted for ${event.title}`,
      content:
        "Ticket access was restricted due to a payment dispute under active review.",
      idempotencyKeyBase: `txn:payment-dispute-restriction:${result.riskCase.id}`,
      metadata: {
        action: "PAYMENT_DISPUTE_TICKET_RESTRICTION",
        eventTitle: event.title,
        referenceId: result.riskCase.id,
        reason: parsedInput.reason,
        supportUrl: `${env.NEXT_PUBLIC_APP_URL}/support`,
      },
      maxAttempts: 6,
    }).catch((error) => {
      console.warn("Failed to enqueue ticket restriction notification", {
        eventId,
        orderId,
        riskCaseId: result.riskCase.id,
        error: error instanceof Error ? error.message : "unknown",
      });
    });
  }

  return {
    riskCase: result.riskCase,
    paymentAttempt,
    restrictedTicketCount: result.restrictedTicketCount,
  };
}

export async function listPaymentDisputes(eventId: string) {
  await requireFinancePermission(eventId, "finance.dispute.list");

  return prisma.riskCase.findMany({
    where: {
      eventId,
      source: "PAYMENT_DISPUTE",
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

export async function updatePaymentDisputeWorkflow(
  eventId: string,
  riskCaseId: string,
  input: UpdatePaymentDisputeWorkflowInput,
) {
  const parsedInput = parseUpdatePaymentDisputeWorkflowInput(input);
  const { session } = await requireFinancePermission(
    eventId,
    "finance.dispute.workflow.update",
  );

  const riskCase = await prisma.riskCase.findFirst({
    where: {
      id: riskCaseId,
      eventId,
      source: "PAYMENT_DISPUTE",
    },
  });

  if (!riskCase) {
    throw new TicketingDomainError(404, "RESERVATION_NOT_FOUND", "Dispute case not found.");
  }

  if (riskCase.status === parsedInput.nextStatus) {
    return riskCase;
  }

  const allowedTransitions = disputeTransitionMap[riskCase.status] ?? [];

  if (!allowedTransitions.includes(parsedInput.nextStatus)) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      `Dispute workflow transition ${riskCase.status} -> ${parsedInput.nextStatus} is not allowed.`,
    );
  }

  const updatedRiskCase = await prisma.riskCase.update({
    where: {
      id: riskCase.id,
    },
    data: {
      status: parsedInput.nextStatus,
    },
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "finance.dispute.workflow.updated",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "RiskCase",
    targetId: riskCase.id,
    reason: parsedInput.reason,
    oldValue: {
      status: riskCase.status,
    },
    newValue: {
      status: updatedRiskCase.status,
    },
  });

  return updatedRiskCase;
}

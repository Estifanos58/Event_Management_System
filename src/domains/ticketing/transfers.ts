import {
  EventStatus,
  NotificationType,
  ScopeType,
  TicketStatus,
  TicketTransferStatus,
  WaitlistStatus,
} from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { prisma } from "@/core/db/prisma";
import { env } from "@/core/env";
import { enqueueSystemNotification } from "@/domains/notifications/service";
import { TicketingDomainError } from "@/domains/ticketing/errors";
import {
  expireReservationsTx,
  requireTicketingSelfServicePermission,
  rotateLegacyTicketQrTokens,
} from "@/domains/ticketing/inventory";
import {
  cancelExpiredChapaTransactions,
  reconcilePendingPayments,
} from "@/domains/ticketing/payments";
import { promoteWaitlist } from "@/domains/ticketing/reservations";
import {
  now,
  parseTicketCancellationInput,
  parseTicketTransferRequestInput,
  parseTicketTransferResponseInput,
} from "@/domains/ticketing/schemas";
import type {
  TicketCancellationInput,
  TicketTransferRequestInput,
  TicketTransferResponseInput,
  TicketingMaintenanceResult,
} from "@/domains/ticketing/types";

function getTransferExpiry(hours?: number) {
  const ttl = hours ?? 24;
  return new Date(Date.now() + ttl * 60 * 60 * 1000);
}

function assertTicketCancelable(ticket: { status: TicketStatus }) {
  if (ticket.status !== TicketStatus.VALID) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "Only VALID tickets can be cancelled.",
    );
  }
}

function assertTransferPending(transfer: {
  status: TicketTransferStatus;
  expiresAt: Date;
}) {
  if (transfer.status !== TicketTransferStatus.PENDING) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "Transfer is not pending.",
    );
  }

  if (transfer.expiresAt.getTime() <= Date.now()) {
    throw new TicketingDomainError(409, "INVALID_STATE", "Transfer has expired.");
  }
}

export async function getMyEventTickets(eventId: string) {
  const authz = await requireTicketingSelfServicePermission(eventId, "ticketing.tickets.mine.read");

  return prisma.ticket.findMany({
    where: {
      eventId,
      OR: [{ ownerId: authz.session.user.id }, { attendeeId: authz.session.user.id }],
    },
    include: {
      ticketClass: {
        select: {
          id: true,
          name: true,
          type: true,
        },
      },
      order: {
        select: {
          id: true,
          status: true,
          totalAmount: true,
          currency: true,
          createdAt: true,
        },
      },
      transfers: {
        where: {
          status: TicketTransferStatus.PENDING,
          expiresAt: {
            gt: now(),
          },
        },
        orderBy: {
          createdAt: "desc",
        },
        take: 1,
      },
    },
    orderBy: {
      issuedAt: "desc",
    },
  });
}

export async function requestTicketTransfer(
  eventId: string,
  ticketId: string,
  input: TicketTransferRequestInput,
) {
  const parsedInput = parseTicketTransferRequestInput(input);
  const authz = await requireTicketingSelfServicePermission(eventId, "ticket.transfer.request");

  const ticket = await prisma.ticket.findFirst({
    where: {
      id: ticketId,
      eventId,
      ownerId: authz.session.user.id,
    },
    select: {
      id: true,
      ownerId: true,
      status: true,
      event: {
        select: {
          title: true,
        },
      },
      ticketClass: {
        select: {
          name: true,
        },
      },
    },
  });

  if (!ticket) {
    throw new TicketingDomainError(404, "TICKET_NOT_FOUND", "Ticket not found.");
  }

  if (ticket.status !== TicketStatus.VALID) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "Only VALID tickets can be transferred.",
    );
  }

  const targetUser = await prisma.user.findUnique({
    where: {
      email: parsedInput.toUserEmail,
    },
    select: {
      id: true,
      email: true,
    },
  });

  if (!targetUser) {
    throw new TicketingDomainError(
      404,
      "UNPROCESSABLE_TICKETING",
      "Transfer target user does not exist.",
    );
  }

  if (targetUser.id === authz.session.user.id) {
    throw new TicketingDomainError(
      422,
      "UNPROCESSABLE_TICKETING",
      "Ticket transfer target must be a different user.",
    );
  }

  const existingPending = await prisma.ticketTransfer.findFirst({
    where: {
      ticketId,
      status: TicketTransferStatus.PENDING,
      expiresAt: {
        gt: now(),
      },
    },
  });

  if (existingPending) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "A pending transfer already exists for this ticket.",
    );
  }

  const transfer = await prisma.ticketTransfer.create({
    data: {
      ticketId,
      fromUserId: authz.session.user.id,
      toUserId: targetUser.id,
      status: TicketTransferStatus.PENDING,
      expiresAt: getTransferExpiry(parsedInput.expiresInHours),
      responseReason: parsedInput.reason,
    },
  });

  await writeAuditEvent({
    actorId: authz.session.user.id,
    action: "ticket.transfer.requested",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "TicketTransfer",
    targetId: transfer.id,
    reason: parsedInput.reason,
    newValue: {
      ticketId,
      toUserId: targetUser.id,
      expiresAt: transfer.expiresAt.toISOString(),
    },
  });

  void enqueueSystemNotification({
    eventId,
    userIds: [targetUser.id],
    type: NotificationType.TICKET_TRANSFER_REQUESTED,
    subject: `Ticket transfer request for ${ticket.event.title}`,
    content:
      "A ticket has been offered to you. Review and respond before the transfer expires.",
    idempotencyKeyBase: `txn:transfer-requested:${transfer.id}`,
    metadata: {
      transferId: transfer.id,
      eventTitle: ticket.event.title,
      ticketLabel: ticket.ticketClass.name,
      fromUserName: authz.session.user.name,
      expiresAt: transfer.expiresAt.toISOString(),
      actionUrl: `${env.NEXT_PUBLIC_APP_URL}/attendee/dashboard`,
    },
    maxAttempts: 6,
  }).catch((error) => {
    console.warn("Failed to enqueue transfer request notification", {
      transferId: transfer.id,
      eventId,
      error: error instanceof Error ? error.message : "unknown",
    });
  });

  return transfer;
}

export async function respondToTicketTransfer(
  eventId: string,
  transferId: string,
  input: TicketTransferResponseInput,
) {
  const parsedInput = parseTicketTransferResponseInput(input);
  const authz = await requireTicketingSelfServicePermission(eventId, "ticket.transfer.respond");

  const transfer = await prisma.ticketTransfer.findUnique({
    where: {
      id: transferId,
    },
    include: {
      fromUser: {
        select: {
          id: true,
          name: true,
        },
      },
      toUser: {
        select: {
          id: true,
          name: true,
        },
      },
      ticket: {
        select: {
          id: true,
          eventId: true,
          status: true,
          qrToken: true,
          event: {
            select: {
              title: true,
            },
          },
          ticketClass: {
            select: {
              name: true,
            },
          },
        },
      },
    },
  });

  if (!transfer || transfer.ticket.eventId !== eventId) {
    throw new TicketingDomainError(404, "TRANSFER_NOT_FOUND", "Transfer not found.");
  }

  if (transfer.toUserId !== authz.session.user.id) {
    throw new TicketingDomainError(403, "INVALID_STATE", "Transfer is not assigned to you.");
  }

  if (transfer.ticket.status !== TicketStatus.VALID) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "Only VALID tickets can complete transfer responses.",
    );
  }

  assertTransferPending(transfer);

  const updatedTransfer = await prisma.$transaction(async (tx) => {
    const status =
      parsedInput.action === "ACCEPT"
        ? TicketTransferStatus.ACCEPTED
        : TicketTransferStatus.REJECTED;

    const nextTransfer = await tx.ticketTransfer.update({
      where: {
        id: transfer.id,
      },
      data: {
        status,
        respondedAt: now(),
        responseReason: parsedInput.reason,
      },
    });

    if (status === TicketTransferStatus.ACCEPTED) {
      await tx.ticket.update({
        where: {
          id: transfer.ticketId,
        },
        data: {
          ownerId: authz.session.user.id,
          attendeeId: authz.session.user.id,
        },
      });
    }

    return nextTransfer;
  });

  await writeAuditEvent({
    actorId: authz.session.user.id,
    action: `ticket.transfer.${parsedInput.action.toLowerCase()}`,
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "TicketTransfer",
    targetId: transfer.id,
    reason: parsedInput.reason,
  });

  void enqueueSystemNotification({
    eventId,
    userIds: [transfer.fromUserId],
    type: NotificationType.TICKET_TRANSFER_UPDATED,
    subject: `Transfer update for ${transfer.ticket.event.title}`,
    content: "A transfer response has been recorded for your ticket.",
    idempotencyKeyBase: `txn:transfer-updated:${updatedTransfer.id}:${updatedTransfer.status}`,
    metadata: {
      transferId: updatedTransfer.id,
      eventTitle: transfer.ticket.event.title,
      ticketLabel: transfer.ticket.ticketClass.name,
      transferStatus: updatedTransfer.status,
      toUserName: transfer.toUser.name,
      reason: parsedInput.reason,
      manageUrl: `${env.NEXT_PUBLIC_APP_URL}/attendee/dashboard`,
    },
    maxAttempts: 6,
  }).catch((error) => {
    console.warn("Failed to enqueue transfer sender update notification", {
      transferId: updatedTransfer.id,
      eventId,
      error: error instanceof Error ? error.message : "unknown",
    });
  });

  if (updatedTransfer.status === TicketTransferStatus.ACCEPTED) {
    void enqueueSystemNotification({
      eventId,
      userIds: [transfer.toUserId],
      type: NotificationType.TICKET_TRANSFER_RECEIVED,
      subject: `You received a ticket for ${transfer.ticket.event.title}`,
      content: "Ticket ownership has been transferred to your account.",
      idempotencyKeyBase: `txn:transfer-received:${updatedTransfer.id}`,
      metadata: {
        transferId: updatedTransfer.id,
        eventTitle: transfer.ticket.event.title,
        ticketLabel: transfer.ticket.ticketClass.name,
        fromUserName: transfer.fromUser.name,
        qrToken: transfer.ticket.qrToken,
        manageUrl: `${env.NEXT_PUBLIC_APP_URL}/attendee/dashboard`,
      },
      maxAttempts: 6,
    }).catch((error) => {
      console.warn("Failed to enqueue transfer recipient notification", {
        transferId: updatedTransfer.id,
        eventId,
        error: error instanceof Error ? error.message : "unknown",
      });
    });
  }

  return updatedTransfer;
}

export async function cancelTicket(
  eventId: string,
  ticketId: string,
  input: TicketCancellationInput,
) {
  const parsedInput = parseTicketCancellationInput(input);
  const authz = await requireTicketingSelfServicePermission(eventId, "ticket.cancel");

  const ticket = await prisma.ticket.findFirst({
    where: {
      id: ticketId,
      eventId,
      OR: [{ ownerId: authz.session.user.id }, { attendeeId: authz.session.user.id }],
    },
    select: {
      id: true,
      status: true,
      event: {
        select: {
          startAt: true,
          status: true,
        },
      },
    },
  });

  if (!ticket) {
    throw new TicketingDomainError(404, "TICKET_NOT_FOUND", "Ticket not found.");
  }

  assertTicketCancelable(ticket);

  if (
    ticket.event.status === EventStatus.LIVE ||
    ticket.event.status === EventStatus.COMPLETED ||
    ticket.event.status === EventStatus.ARCHIVED ||
    ticket.event.startAt.getTime() <= Date.now()
  ) {
    throw new TicketingDomainError(
      409,
      "INVALID_STATE",
      "Ticket cancellation is not allowed after event start.",
    );
  }

  const updated = await prisma.ticket.update({
    where: {
      id: ticket.id,
    },
    data: {
      status: TicketStatus.CANCELLED,
      cancelledAt: now(),
      cancellationReason: parsedInput.reason,
    },
  });

  await writeAuditEvent({
    actorId: authz.session.user.id,
    action: "ticket.cancelled",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Ticket",
    targetId: ticket.id,
    reason: parsedInput.reason,
  });

  return updated;
}

export async function runTicketingMaintenance(
  eventId?: string,
  options?: {
    runExpiration?: boolean;
    runPaymentReconciliation?: boolean;
    runLegacyQrRotation?: boolean;
    reconcileMinAgeMs?: number;
  },
): Promise<TicketingMaintenanceResult> {
  const runExpiration = options?.runExpiration ?? true;
  const runPaymentReconciliation = options?.runPaymentReconciliation ?? true;
  const runLegacyQrRotation = options?.runLegacyQrRotation ?? false;
  const reconcileMinAgeMs = options?.reconcileMinAgeMs ?? 2 * 60_000;

  let expiredReservations = 0;
  let expiredTransfers = 0;
  let expiredWaitlistClaims = 0;

  if (runExpiration) {
    [expiredReservations, expiredTransfers, expiredWaitlistClaims] =
      await prisma.$transaction(async (tx) => {
        const expiredReservationsCount = await expireReservationsTx(tx, eventId);

        const expiredTransfersUpdate = await tx.ticketTransfer.updateMany({
          where: {
            status: TicketTransferStatus.PENDING,
            expiresAt: {
              lte: now(),
            },
            ...(eventId
              ? {
                  ticket: {
                    eventId,
                  },
                }
              : {}),
          },
          data: {
            status: TicketTransferStatus.EXPIRED,
            respondedAt: now(),
          },
        });

        const expiredWaitlistClaimsUpdate = await tx.waitlistEntry.updateMany({
          where: {
            status: WaitlistStatus.NOTIFIED,
            claimExpiresAt: {
              lte: now(),
            },
            ...(eventId
              ? {
                  eventId,
                }
              : {}),
          },
          data: {
            status: WaitlistStatus.EXPIRED,
          },
        });

        return [
          expiredReservationsCount,
          expiredTransfersUpdate.count,
          expiredWaitlistClaimsUpdate.count,
        ];
      });
  }

  let promotedWaitlistEntries = 0;
  let reconciledPaymentAttempts = 0;
  let cancelledProviderTransactions = 0;
  let rotatedLegacyQrTokens = 0;

  if (runPaymentReconciliation) {
    cancelledProviderTransactions = await cancelExpiredChapaTransactions(eventId);
  }

  if (runLegacyQrRotation) {
    rotatedLegacyQrTokens = await rotateLegacyTicketQrTokens(eventId);
  }

  if (eventId && runExpiration) {
    const promoted = await promoteWaitlist(eventId);
    promotedWaitlistEntries = promoted.promoted;
  } else if (!eventId && runPaymentReconciliation) {
    const reconciliation = await reconcilePendingPayments(100, {
      minAgeMs: reconcileMinAgeMs,
    });
    reconciledPaymentAttempts = reconciliation.checked;
  }

  return {
    expiredReservations,
    promotedWaitlistEntries,
    expiredTransfers,
    expiredWaitlistClaims,
    reconciledPaymentAttempts,
    rotatedLegacyQrTokens,
    cancelledProviderTransactions,
  };
}

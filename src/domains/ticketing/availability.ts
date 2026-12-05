export type TicketSalesStatus =
  | "AVAILABLE"
  | "NOT_STARTED"
  | "ENDED"
  | "SOLD_OUT"
  | "PAUSED"
  | "EVENT_ENDED"
  | "UNAVAILABLE";

export type EventAvailabilityContext = {
  status: string;
  ticketSalesPaused: boolean;
  endAt: Date | string;
  remainingTickets?: number | null;
};

export type TicketClassAvailabilityInput = {
  id: string;
  name: string;
  capacity: number;
  perOrderLimit: number;
  salesStartAt: Date | string;
  salesEndAt: Date | string;
  soldCount?: number;
  activeHoldCount?: number;
};

export type TicketClassAvailabilityEvaluation = {
  status: TicketSalesStatus;
  isAvailable: boolean;
  reason: string | null;
  tierRemaining: number;
  remaining: number;
  maxOrderQuantity: number;
};

const RESERVABLE_EVENT_STATUSES = new Set(["PUBLISHED", "LIVE"]);

function toEpochMs(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

/**
 * Shared availability evaluator used by both backend reservation validation
 * and frontend discovery/checkout UI so rules and messages stay consistent.
 */
export function evaluateTicketClassAvailability(
  event: EventAvailabilityContext,
  ticketClass: TicketClassAvailabilityInput,
  currentTime: Date = new Date(),
): TicketClassAvailabilityEvaluation {
  const nowMs = currentTime.getTime();
  const salesStartMs = toEpochMs(ticketClass.salesStartAt);
  const salesEndMs = toEpochMs(ticketClass.salesEndAt);
  const eventEndMs = toEpochMs(event.endAt);

  const sold = Math.max(0, ticketClass.soldCount ?? 0);
  const activeHolds = Math.max(0, ticketClass.activeHoldCount ?? 0);
  const tierRemaining = Math.max(0, ticketClass.capacity - sold - activeHolds);
  const remaining =
    event.remainingTickets !== undefined && event.remainingTickets !== null
      ? Math.max(0, Math.min(tierRemaining, event.remainingTickets))
      : tierRemaining;
  const maxOrderQuantity = Math.max(0, Math.min(ticketClass.perOrderLimit, remaining));

  if (!RESERVABLE_EVENT_STATUSES.has(event.status)) {
    return {
      status: "UNAVAILABLE",
      isAvailable: false,
      reason: "Reservations are allowed only when event status is PUBLISHED or LIVE.",
      tierRemaining,
      remaining,
      maxOrderQuantity: 0,
    };
  }

  if (event.ticketSalesPaused) {
    return {
      status: "PAUSED",
      isAvailable: false,
      reason: "Ticket sales are currently paused for this event.",
      tierRemaining,
      remaining,
      maxOrderQuantity: 0,
    };
  }

  if (Number.isFinite(eventEndMs) && nowMs > eventEndMs) {
    return {
      status: "EVENT_ENDED",
      isAvailable: false,
      reason: "Sales have ended because this event has already concluded.",
      tierRemaining,
      remaining,
      maxOrderQuantity: 0,
    };
  }

  if (Number.isFinite(salesStartMs) && nowMs < salesStartMs) {
    return {
      status: "NOT_STARTED",
      isAvailable: false,
      reason: `Sales have not started for ticket class ${ticketClass.name}.`,
      tierRemaining,
      remaining,
      maxOrderQuantity: 0,
    };
  }

  if (Number.isFinite(salesEndMs) && nowMs > salesEndMs) {
    return {
      status: "ENDED",
      isAvailable: false,
      reason: `Sales have ended for ticket class ${ticketClass.name}.`,
      tierRemaining,
      remaining,
      maxOrderQuantity: 0,
    };
  }

  if (remaining <= 0) {
    return {
      status: "SOLD_OUT",
      isAvailable: false,
      reason: `Ticket class ${ticketClass.name} is sold out.`,
      tierRemaining,
      remaining: 0,
      maxOrderQuantity: 0,
    };
  }

  return {
    status: "AVAILABLE",
    isAvailable: true,
    reason: null,
    tierRemaining,
    remaining,
    maxOrderQuantity,
  };
}

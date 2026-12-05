import { notFound } from "next/navigation";
import { CheckoutFlow } from "@/components/attendee/checkout/checkout-flow";
import { getServerSessionOrNull } from "@/core/auth/session";
import { getDiscoverableEventDetail } from "@/domains/discovery/service";
import { listPaymentProviderAvailability } from "@/domains/payments/providers/registry";
import { getActiveReservationForUser } from "@/domains/ticketing/service";

type CheckoutPageProps = {
  params: Promise<{
    eventId: string;
  }>;
  searchParams: Promise<{
    ticketClassId?: string;
    qty?: string;
  }>;
};

export default async function CheckoutPage({
  params,
  searchParams,
}: CheckoutPageProps) {
  const [{ eventId }, query, session] = await Promise.all([
    params,
    searchParams,
    getServerSessionOrNull(),
  ]);

  const detail = await getDiscoverableEventDetail(eventId);

  if (!detail) {
    notFound();
  }

  const activeReservation = await getActiveReservationForUser(eventId).catch(() => null);

  const initialReservation = activeReservation
    ? {
        id: activeReservation.id,
        expiresAt: activeReservation.expiresAt.toISOString(),
        items: activeReservation.items.map(
          (item: { ticketClassId: string; quantity: number }) => ({
            ticketClassId: item.ticketClassId,
            quantity: item.quantity,
          }),
        ),
      }
    : null;

  const validRequestedTier = detail.ticketClasses.find(
    (tc) => tc.id === query.ticketClassId,
  );
  const firstAvailableTier = detail.ticketClasses.find((tc) => tc.isAvailable);
  const initialTicketClassId =
    validRequestedTier?.id ??
    initialReservation?.items[0]?.ticketClassId ??
    firstAvailableTier?.id ??
    detail.ticketClasses[0]?.id;

  const parsedQty = Number(query.qty);
  const initialQuantity =
    Number.isInteger(parsedQty) && parsedQty >= 1 && parsedQty <= 10
      ? parsedQty
      : initialReservation?.items[0]?.quantity ?? 1;

  const availableProviders = listPaymentProviderAvailability();

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#E24A22]">
              Attendee Checkout
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0B0D11]">
              {detail.title}
            </h1>
            <p className="mt-1 text-sm text-[#575B66]">
              Hosted by {detail.organizer.name} · {detail.availability.displayLabel}
            </p>
          </div>
          <span className="rounded-lg border border-[#E4E4DE] bg-[#F8F8F6] px-3 py-1.5 font-mono text-xs text-[#575B66]">
            Idempotent Hold &amp; Payment
          </span>
        </div>
      </div>

      <CheckoutFlow
        eventId={eventId}
        eventTitle={detail.title}
        ticketClasses={detail.ticketClasses}
        initialReservation={initialReservation}
        initialTicketClassId={initialTicketClassId}
        initialQuantity={initialQuantity}
        availableProviders={availableProviders}
        userDefaults={{
          name: session?.user.name ?? "",
          email: session?.user.email ?? "",
        }}
      />
    </div>
  );
}

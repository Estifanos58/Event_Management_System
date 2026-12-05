import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import { getDiscoverableEventDetail } from "@/domains/discovery/service";
import { getActiveReservationForUser, getMyEventTickets } from "@/domains/ticketing/service";

const FALLBACK_EVENT_COVER = "/images/hero-gathering.jpg";

type AttendeeEventDetailPageProps = {
  params: Promise<{
    eventId: string;
  }>;
};

function formatDateTime(value: string, timezone: string) {
  return formatDateTimeInTimezone(value, timezone);
}

export default async function AttendeeEventDetailPage({ params }: AttendeeEventDetailPageProps) {
  const { eventId } = await params;
  const detail = await getDiscoverableEventDetail(eventId);

  if (!detail) {
    notFound();
  }

  const [reservation, myTickets] = await Promise.all([
    getActiveReservationForUser(eventId).catch(() => null),
    getMyEventTickets(eventId).catch(() => []),
  ]);

  const heroImage = detail.coverImageUrl ?? detail.galleryImages[0] ?? FALLBACK_EVENT_COVER;

  const ticketClassById = new Map(detail.ticketClasses.map((ticketClass) => [ticketClass.id, ticketClass]));

  return (
    <div className="space-y-6">
      <section className="relative h-[300px] overflow-hidden rounded-2xl border border-[#E4E4DE] bg-[#0B0D11]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={heroImage} alt={detail.title} className="h-full w-full object-cover opacity-85" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D11]/90 via-[#0B0D11]/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-6 text-white">
          <p className="font-mono text-xs font-medium text-white/80">
            {detail.venueMode} · {detail.organizer.region}
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight">{detail.title}</h1>
          <p className="mt-1 text-sm text-white/80">{detail.organizer.name}</p>
        </div>
      </section>

      <Card>
        <CardHeader className="border-b border-[#E4E4DE] pb-4">
          <CardTitle>Event Overview</CardTitle>
          <CardDescription>
            {detail.organizer.name} · {detail.timezone} · {formatDateTime(detail.startAt, detail.timezone)}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-5 text-sm text-[#575B66]">
          <p className="leading-relaxed text-[#0B0D11]">
            {detail.description ?? "No description provided."}
          </p>
          <p className="font-mono text-xs text-[#575B66] tabular-nums">
            Availability: {detail.availability.displayLabel} · Reputation:{" "}
            {detail.reputation.eventReputationScore.toFixed(2)} · Rating:{" "}
            {detail.feedbackSummary.ratingAverage.toFixed(1)} ({detail.feedbackSummary.ratingCount})
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link
              href={`/attendee/checkout/${detail.id}`}
              className="inline-flex h-10 items-center rounded-xl bg-[#E24A22] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#C43A16] whitespace-nowrap shrink-0"
            >
              Start checkout
            </Link>
            <Link
              href="/attendee/events"
              className="inline-flex h-10 items-center rounded-xl border border-[#E4E4DE] px-4 text-xs font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11] whitespace-nowrap shrink-0"
            >
              Back to events
            </Link>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b border-[#E4E4DE] pb-4">
          <CardTitle>Event Gallery</CardTitle>
          <CardDescription>Visuals and venue media from the organizer.</CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          {detail.galleryImages.length === 0 ? (
            <p className="text-sm text-[#575B66]">No gallery images were added for this event.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {detail.galleryImages.map((imageUrl, index) => (
                <div
                  key={`${imageUrl}:${index}`}
                  className="overflow-hidden rounded-xl border border-[#E4E4DE] bg-[#F3F2EE]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt={`${detail.title} gallery ${index + 1}`}
                    className="aspect-video h-full w-full object-cover"
                  />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader className="border-b border-[#E4E4DE] pb-4">
            <CardTitle>Ticket Tiers</CardTitle>
            <CardDescription>Pricing, capacity, and sales windows configured for this event.</CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {detail.ticketClasses.length === 0 ? (
              <p className="text-sm text-[#575B66]">No ticket classes available yet.</p>
            ) : (
              <ul className="divide-y divide-[#E4E4DE]">
                {detail.ticketClasses.map((ticketClass) => (
                  <li key={ticketClass.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0B0D11]">
                        {ticketClass.name} ({ticketClass.type})
                      </p>
                      <p className="mt-0.5 text-xs text-[#575B66] tabular-nums">
                        Capacity {ticketClass.capacity} · Sales{" "}
                        {formatDateTime(ticketClass.salesStartAt, detail.timezone)} to{" "}
                        {formatDateTime(ticketClass.salesEndAt, detail.timezone)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-bold text-[#0B0D11] tabular-nums">
                        {ticketClass.price.toFixed(2)} {ticketClass.currency}
                      </span>
                      <Link
                        href={`/attendee/checkout/${detail.id}?ticketClassId=${encodeURIComponent(ticketClass.id)}&qty=1`}
                        className="inline-flex h-8 items-center rounded-lg bg-[#0B0D11] px-3 text-xs font-semibold text-white hover:bg-[#1E232B] whitespace-nowrap shrink-0"
                      >
                        Select
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="border-b border-[#E4E4DE] pb-4">
              <CardTitle>Active Reservation</CardTitle>
              <CardDescription>Current hold state for your account in this event.</CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              {!reservation ? (
                <p className="text-sm text-[#575B66]">No active reservation found.</p>
              ) : (
                <div className="space-y-3 text-sm text-[#575B66]">
                  <p className="font-mono text-xs text-[#0B0D11]">
                    ID: {reservation.id}
                  </p>
                  <p className="text-xs tabular-nums">
                    Expires: {formatDateTimeInTimezone(reservation.expiresAt, detail.timezone)}
                  </p>
                  <ul className="divide-y divide-[#E4E4DE] border-t border-[#E4E4DE] pt-2">
                    {reservation.items.map((item) => {
                      const ticketClass = ticketClassById.get(item.ticketClassId);

                      return (
                        <li
                          key={`${item.ticketClassId}:${item.quantity}`}
                          className="flex items-center justify-between py-2 text-xs text-[#0B0D11] tabular-nums"
                        >
                          <span>{ticketClass?.name ?? item.ticketClassId}</span>
                          <span className="font-mono font-semibold">x{item.quantity}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-[#E4E4DE] pb-4">
              <CardTitle>My Tickets for This Event</CardTitle>
              <CardDescription>Passes where you are owner or designated attendee.</CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              {myTickets.length === 0 ? (
                <p className="text-sm text-[#575B66]">No tickets found for this event.</p>
              ) : (
                <ul className="divide-y divide-[#E4E4DE] text-sm">
                  {myTickets.map((ticket) => (
                    <li key={ticket.id} className="flex items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0B0D11]">
                          {ticket.ticketClass.name} · {ticket.status}
                        </p>
                        <p className="font-mono text-xs text-[#575B66]">Order {ticket.order.id}</p>
                      </div>
                      <Link
                        href={`/attendee/tickets/${ticket.id}`}
                        className="inline-flex h-8 items-center rounded-lg border border-[#E4E4DE] px-3 text-xs font-semibold text-[#0B0D11] hover:border-[#0B0D11] whitespace-nowrap shrink-0"
                      >
                        Open
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

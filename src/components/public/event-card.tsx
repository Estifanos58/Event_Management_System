import Link from "next/link";
import { ArrowUpRight, Star } from "lucide-react";
import { EventCoverImage } from "@/components/public/event-cover-image";
import { MotionCardLift } from "@/components/public/motion-primitives";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import type { DiscoveryEventCard } from "@/domains/discovery/types";

function formatPrice(amount: number | null, currency: string | null) {
  if (amount === null) {
    return "Pass info pending";
  }

  if (amount <= 0) {
    return "Free";
  }

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency ?? "USD",
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${amount.toFixed(0)} ${currency ?? ""}`.trim();
  }
}

function formatVenueLine(event: DiscoveryEventCard) {
  if (event.venueMode === "VIRTUAL") {
    return `Virtual · ${event.organizer.region}`;
  }

  if (event.venueName) {
    return `${event.venueName} · ${event.organizer.region}`;
  }

  return event.organizer.region;
}

export function PublicEventCard({
  event,
  showDescription = true,
}: {
  event: DiscoveryEventCard;
  showDescription?: boolean;
}) {
  const schedule = formatDateTimeInTimezone(event.startAt, event.timezone);
  const priceLabel = formatPrice(event.minPrice, event.currency);
  const availabilityLabel = event.soldOut
    ? "Sold out"
    : event.remainingTickets === null
      ? "Open registration"
      : `${event.remainingTickets} left`;

  return (
    <MotionCardLift className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#E4E4DE] bg-white transition-colors duration-200 hover:border-[#0B0D11]/25 hover:shadow-md">
      <Link
        href={`/discover/${event.id}`}
        className="relative block aspect-16/10 overflow-hidden bg-[#F1F1EE]"
      >
        <EventCoverImage
          src={event.coverImageUrl}
          category={event.category}
          alt={event.title}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-[#0B0D11]/72 via-[#0B0D11]/20 to-transparent"
        />
        <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs font-medium text-white/95">
          <span className="truncate capitalize">{event.venueMode.toLowerCase()}</span>
          <span className="font-mono tabular-nums">{availabilityLabel}</span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#575B66]">
          <p className="truncate">
            <span className="font-semibold text-[#E24A22]">
              {event.category ?? "Event"}
            </span>
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">{schedule}</span>
          </p>
          {event.ratingCount > 0 ? (
            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-[#0B0D11] tabular-nums">
              <Star className="h-3.5 w-3.5 fill-[#E24A22] text-[#E24A22]" aria-hidden="true" />
              {event.ratingAverage.toFixed(1)}
            </span>
          ) : null}
        </div>

        <h3 className="mt-2.5 font-display text-lg font-bold leading-snug tracking-tight text-[#0B0D11]">
          <Link
            href={`/discover/${event.id}`}
            className="transition-colors duration-150 group-hover:text-[#E24A22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
          >
            {event.title}
          </Link>
        </h3>

        {showDescription ? (
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#575B66]">
            {event.description ?? "Schedule, ticket tiers, and venue details inside."}
          </p>
        ) : null}

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between gap-3 border-t border-[#E4E4DE] pt-3.5">
            <div className="min-w-0">
              <p className="truncate text-xs text-[#575B66]">{formatVenueLine(event)}</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#0B0D11] tabular-nums">
                {priceLabel === "Free" ? "Free entry" : `From ${priceLabel}`}
              </p>
            </div>
            <Link
              href={`/discover/${event.id}`}
              aria-label={`View ${event.title}`}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E4DE] bg-[#F8F8F6] text-[#0B0D11] transition-colors duration-150 group-hover:border-[#0B0D11] group-hover:bg-[#0B0D11] group-hover:text-white"
            >
              <ArrowUpRight
                className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </div>
    </MotionCardLift>
  );
}

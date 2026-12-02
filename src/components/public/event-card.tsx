import Link from "next/link";
import { ArrowUpRight, Star } from "lucide-react";
import { EventCoverImage } from "@/components/public/event-cover-image";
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
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-[#E6E3DC] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0F1419]/25 hover:shadow-md">
      <Link
        href={`/discover/${event.id}`}
        className="relative block aspect-16/10 overflow-hidden bg-[#F2EFE9]"
      >
        <EventCoverImage
          src={event.coverImageUrl}
          category={event.category}
          alt={event.title}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-[#0F1419]/55 to-transparent"
        />
        <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs font-medium text-white/95">
          <span className="truncate">{event.venueMode.toLowerCase()}</span>
          <span className="font-mono tabular-nums">{availabilityLabel}</span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#5C636E]">
          <p className="truncate">
            {event.category ? (
              <span className="font-semibold text-[#D94E28]">{event.category}</span>
            ) : (
              <span className="font-semibold text-[#D94E28]">Event</span>
            )}
            {" · "}
            <span className="tabular-nums">{schedule}</span>
          </p>
          {event.ratingCount > 0 ? (
            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-[#0F1419] tabular-nums">
              <Star className="h-3.5 w-3.5 fill-[#D94E28] text-[#D94E28]" aria-hidden="true" />
              {event.ratingAverage.toFixed(1)}
            </span>
          ) : null}
        </div>

        <h3 className="mt-2.5 font-display text-lg font-bold leading-snug tracking-tight text-[#0F1419]">
          <Link
            href={`/discover/${event.id}`}
            className="transition-colors duration-150 group-hover:text-[#D94E28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]"
          >
            {event.title}
          </Link>
        </h3>

        {showDescription ? (
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#5C636E]">
            {event.description ?? "Schedule, ticket tiers, and venue details inside."}
          </p>
        ) : null}

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between gap-3 border-t border-[#E6E3DC] pt-3.5">
            <div className="min-w-0">
              <p className="truncate text-xs text-[#5C636E]">{formatVenueLine(event)}</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F1419] tabular-nums">
                {priceLabel === "Free" ? "Free entry" : `From ${priceLabel}`}
              </p>
            </div>
            <Link
              href={`/discover/${event.id}`}
              aria-label={`View ${event.title}`}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E6E3DC] bg-[#FAF9F6] text-[#0F1419] transition-colors duration-150 group-hover:border-[#0F1419] group-hover:bg-[#0F1419] group-hover:text-white"
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

import { env } from "@/core/env";
import type { DiscoverableEventDetail } from "@/domains/discovery/types";
import { resolveEventFallbackImage } from "@/lib/event-cover";

export const SITE_NAME = "Dinkinesh";
export const DEFAULT_SITE_TITLE =
  "Dinkinesh — Live Events, Ticketing & Venue Operations";
export const DEFAULT_SITE_DESCRIPTION =
  "Discover curated conferences, live concerts, design exhibitions, and community gatherings with instant reservations, multi-provider checkout, and reliable venue check-in.";

export function getSiteOrigin(): string {
  const raw = env.NEXT_PUBLIC_APP_URL || env.BETTER_AUTH_URL || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export function absoluteUrl(path: string): string {
  const origin = getSiteOrigin();
  if (!path || path === "/") {
    return origin;
  }
  return new URL(path.startsWith("/") ? path : `/${path}`, `${origin}/`).toString();
}

export function resolveSeoImageUrl(
  imageUrl?: string | null,
  category?: string | null,
  seedKey?: string | null,
): string {
  const trimmed = imageUrl?.trim();
  const candidate =
    trimmed && !trimmed.includes("images.unsplash.com")
      ? trimmed
      : resolveEventFallbackImage(category, seedKey);

  if (candidate.startsWith("http://") || candidate.startsWith("https://")) {
    return candidate;
  }

  return absoluteUrl(candidate);
}

export function truncateDescription(text: string | null | undefined, maxLength = 160): string {
  const cleaned = text?.replace(/\s+/g, " ").trim();
  if (!cleaned) {
    return DEFAULT_SITE_DESCRIPTION;
  }
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

export function safeJsonLdSerialize(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function buildOrganizationJsonLd() {
  const origin = getSiteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: origin,
    logo: absoluteUrl("/icon-512x512.png"),
    description: DEFAULT_SITE_DESCRIPTION,
  };
}

export function buildWebSiteJsonLd() {
  const origin = getSiteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: origin,
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${origin}/discover?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

function mapSchemaAttendanceMode(venueMode: string): string {
  switch (venueMode) {
    case "VIRTUAL":
      return "https://schema.org/OnlineEventAttendanceMode";
    case "HYBRID":
      return "https://schema.org/MixedEventAttendanceMode";
    default:
      return "https://schema.org/OfflineEventAttendanceMode";
  }
}

function buildEventLocationJsonLd(detail: DiscoverableEventDetail, eventUrl: string) {
  const virtualLocation = {
    "@type": "VirtualLocation",
    url: detail.virtualMeetingUrl ?? eventUrl,
  };

  const physicalLocation = {
    "@type": "Place",
    name: detail.venueName ?? detail.organizer.region,
    address: detail.venueAddress
      ? {
          "@type": "PostalAddress",
          streetAddress: detail.venueAddress,
          addressRegion: detail.organizer.region,
        }
      : {
          "@type": "PostalAddress",
          addressRegion: detail.organizer.region,
        },
  };

  if (detail.venueMode === "VIRTUAL") {
    return virtualLocation;
  }

  if (detail.venueMode === "HYBRID") {
    return [physicalLocation, virtualLocation];
  }

  return physicalLocation;
}

export function buildEventJsonLd(detail: DiscoverableEventDetail) {
  const eventUrl = absoluteUrl(`/discover/${detail.id}`);
  const imageUrl = resolveSeoImageUrl(
    detail.coverImageUrl ?? detail.galleryImages[0],
    detail.category,
    detail.id,
  );

  const offers = detail.ticketClasses.map((ticketClass) => {
    const inStock =
      !detail.availability.soldOut &&
      !detail.availability.ticketSalesPaused &&
      ticketClass.isAvailable !== false &&
      (ticketClass.remaining === undefined || ticketClass.remaining > 0);

    return {
      "@type": "Offer",
      name: ticketClass.name,
      price: ticketClass.price,
      priceCurrency: ticketClass.currency,
      availability: inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/SoldOut",
      validFrom: ticketClass.salesStartAt,
      validThrough: ticketClass.salesEndAt,
      url: eventUrl,
    };
  });

  const payload: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: detail.title,
    description: truncateDescription(detail.description, 320),
    url: eventUrl,
    startDate: detail.startAt,
    endDate: detail.endAt,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: mapSchemaAttendanceMode(detail.venueMode),
    location: buildEventLocationJsonLd(detail, eventUrl),
    image: [imageUrl],
    organizer: {
      "@type": "Organization",
      name: detail.organizer.name,
    },
  };

  if (offers.length > 0) {
    payload.offers = offers;
  }

  if (detail.feedbackSummary.ratingCount > 0) {
    payload.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(detail.feedbackSummary.ratingAverage.toFixed(1)),
      reviewCount: detail.feedbackSummary.ratingCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  return payload;
}

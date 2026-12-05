import { EventStatus, EventVisibility, Prisma, VenueMode } from "@prisma/client";
import { z } from "zod";
import { normalizeEventCategory } from "@/domains/events/categories";
import type { DiscoveryFeedbackQueryInput } from "@/domains/discovery/types";

export const DISCOVERY_VISIBILITY = [
  EventVisibility.PUBLIC,
  EventVisibility.UNLISTED,
] as const;

export const DISCOVERY_LIST_STATUSES = [
  EventStatus.PUBLISHED,
  EventStatus.LIVE,
] as const;

export const DISCOVERY_DETAIL_STATUSES = [
  EventStatus.PUBLISHED,
  EventStatus.LIVE,
  EventStatus.COMPLETED,
  EventStatus.POSTPONED,
  EventStatus.CANCELLED,
] as const;

export const SEARCH_SYNONYMS: Record<string, string[]> = {
  concert: ["music", "gig", "live"],
  conference: ["summit", "forum", "convention"],
  meetup: ["networking", "community"],
  webinar: ["virtual", "online", "workshop"],
  expo: ["exhibition", "fair", "showcase"],
  festival: ["celebration", "music", "culture"],
};

export const FEEDBACK_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const FEEDBACK_RATE_LIMIT_COUNT = 5;
export const FEEDBACK_BURST_WINDOW_MS = 24 * 60 * 60 * 1000;
export const FEEDBACK_BURST_LIMIT = 12;
export const DUPLICATE_REVIEW_WINDOW_MS = 24 * 60 * 60 * 1000;
export const DUPLICATE_REVIEW_THRESHOLD = 3;
export const RATING_CLUSTER_WINDOW_MS = 2 * 60 * 60 * 1000;
export const RATING_CLUSTER_MIN_COUNT = 8;
export const RATING_CLUSTER_RATIO = 0.85;

export const discoveryQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    category: z.string().trim().max(80).optional(),
    location: z.string().trim().max(120).optional(),
    organizer: z.string().trim().max(120).optional(),
    eventType: z.enum(VenueMode).optional(),
    dateFrom: z.coerce.date().optional(),
    dateTo: z.coerce.date().optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    minRating: z.coerce.number().min(1).max(5).optional(),
    availability: z.enum(["AVAILABLE", "SOLD_OUT"]).optional(),
    sort: z.enum(["relevance", "date", "popularity", "rating", "price"]).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(50).optional(),
  })
  .refine(
    (payload) => !(payload.dateFrom && payload.dateTo) || payload.dateFrom <= payload.dateTo,
    {
      message: "dateTo must be on or after dateFrom.",
      path: ["dateTo"],
    },
  )
  .refine(
    (payload) =>
      !(payload.minPrice !== undefined && payload.maxPrice !== undefined) ||
      payload.minPrice <= payload.maxPrice,
    {
      message: "maxPrice must be greater than or equal to minPrice.",
      path: ["maxPrice"],
    },
  );

export const suggestionQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(20).optional(),
});

export const recommendationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(30).optional(),
});

export const feedbackInputSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  reviewText: z.string().trim().max(1_500).optional(),
  tags: z.array(z.string().trim().min(2).max(40)).max(12).optional(),
});

export const feedbackQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(20).optional(),
});

export function now() {
  return new Date();
}

export function roundCurrency(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function normalizeOptionalText(value?: string) {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

export function normalizeCategoryFilterValue(value?: string): string | undefined {
  const normalized = normalizeEventCategory(value);
  if (!normalized || normalized.toLowerCase() === "all") {
    return undefined;
  }

  return normalized;
}

export function isHttpUrl(value: string) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function parseGalleryImages(value: Prisma.JsonValue | null | undefined) {
  if (!Array.isArray(value)) {
    return [] as string[];
  }

  return Array.from(
    new Set(
      value
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter((item) => item.length > 0 && isHttpUrl(item)),
    ),
  );
}

export function toNumber(value: Prisma.Decimal | number | null | undefined) {
  if (value === null || value === undefined) {
    return 0;
  }

  if (typeof value === "number") {
    return value;
  }

  return Number(value.toString());
}

export function uniqueStrings(items: string[]) {
  return Array.from(new Set(items));
}

export function parseDiscoveryQueryInput(input: unknown) {
  const parsed = discoveryQuerySchema.parse(input);

  return {
    q: normalizeOptionalText(parsed.q),
    category: normalizeCategoryFilterValue(parsed.category),
    location: normalizeOptionalText(parsed.location),
    organizer: normalizeOptionalText(parsed.organizer),
    eventType: parsed.eventType,
    dateFrom: parsed.dateFrom,
    dateTo: parsed.dateTo,
    minPrice: parsed.minPrice,
    maxPrice: parsed.maxPrice,
    minRating: parsed.minRating,
    availability: parsed.availability,
    sort: parsed.sort ?? "relevance",
    page: parsed.page ?? 1,
    pageSize: parsed.pageSize ?? 12,
  };
}

export type ParsedDiscoveryQueryInput = ReturnType<typeof parseDiscoveryQueryInput>;

export function parseSuggestionInput(input: unknown) {
  const parsed = suggestionQuerySchema.parse(input);

  return {
    q: normalizeOptionalText(parsed.q),
    limit: parsed.limit ?? 8,
  };
}

export function parseRecommendationInput(input: unknown) {
  const parsed = recommendationQuerySchema.parse(input);

  return {
    limit: parsed.limit ?? 8,
  };
}

export function parseFeedbackInput(input: unknown) {
  const parsed = feedbackInputSchema.parse(input);

  return {
    rating: parsed.rating,
    reviewText: normalizeOptionalText(parsed.reviewText),
    tags: uniqueStrings((parsed.tags ?? []).map((tag) => tag.trim().toLowerCase())),
  };
}

export function parseFeedbackQueryInput(input: DiscoveryFeedbackQueryInput | undefined) {
  const parsed = feedbackQuerySchema.parse(input ?? {});

  return {
    page: parsed.page ?? 1,
    pageSize: parsed.pageSize ?? 10,
  };
}

import { Prisma, TicketStatus, VenueMode } from "@prisma/client";
import { prisma } from "@/core/db/prisma";
import {
  DISCOVERY_LIST_STATUSES,
  DISCOVERY_VISIBILITY,
  SEARCH_SYNONYMS,
  now,
  parseGalleryImages,
  roundCurrency,
  toNumber,
  uniqueStrings,
  type ParsedDiscoveryQueryInput,
} from "@/domains/discovery/schemas";
import type { DiscoveryEventCard, DiscoverySort } from "@/domains/discovery/types";

export type DiscoveryEventRow = Prisma.EventGetPayload<{
  include: {
    organization: {
      select: {
        id: true;
        displayName: true;
        region: true;
      };
    };
    ticketClasses: {
      select: {
        id: true;
        name: true;
        type: true;
        price: true;
        currency: true;
        capacity: true;
        salesStartAt: true;
        salesEndAt: true;
      };
    };
  };
}>;

export type EventSignal = {
  ratingAverage: number;
  ratingCount: number;
  soldTickets: number;
  usedTickets: number;
  attendanceRate: number;
  popularityScore: number;
  reputationScore: number;
  platformScore: number;
};

export type UserBehaviorProfile = {
  engagedEventIds: Set<string>;
  preferredVenueModes: Map<VenueMode, number>;
  preferredOrganizerIds: Set<string>;
  interestTokens: Set<string>;
};

export function tokenize(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/g)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
}

export function expandSearchTerms(query: string) {
  const baseTokens = tokenize(query);
  const expanded = new Set<string>(baseTokens);

  for (const token of baseTokens) {
    const synonyms = SEARCH_SYNONYMS[token] ?? [];

    for (const synonym of synonyms) {
      expanded.add(synonym.toLowerCase());
      for (const nested of tokenize(synonym)) {
        expanded.add(nested);
      }
    }
  }

  return Array.from(expanded);
}

export function levenshteinDistance(left: string, right: string) {
  if (left === right) {
    return 0;
  }

  if (left.length === 0) {
    return right.length;
  }

  if (right.length === 0) {
    return left.length;
  }

  const matrix: number[][] = Array.from({ length: left.length + 1 }, () => []);

  for (let i = 0; i <= left.length; i += 1) {
    matrix[i][0] = i;
  }

  for (let j = 0; j <= right.length; j += 1) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= left.length; i += 1) {
    for (let j = 1; j <= right.length; j += 1) {
      const substitutionCost = left[i - 1] === right[j - 1] ? 0 : 1;

      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + substitutionCost,
      );
    }
  }

  return matrix[left.length][right.length];
}

export function isFuzzyMatch(term: string, word: string) {
  const lengthDelta = Math.abs(term.length - word.length);

  if (lengthDelta > 2) {
    return false;
  }

  const maxDistance = term.length <= 5 ? 1 : 2;
  return levenshteinDistance(term, word) <= maxDistance;
}

function getEventMinPrice(event: DiscoveryEventRow) {
  if (event.ticketClasses.length === 0) {
    return {
      minPrice: null,
      currency: null,
    };
  }

  let minPrice = Number.POSITIVE_INFINITY;
  let currency: string | null = null;

  for (const ticketClass of event.ticketClasses) {
    const price = toNumber(ticketClass.price);

    if (price < minPrice) {
      minPrice = price;
      currency = ticketClass.currency;
    }
  }

  return {
    minPrice: Number.isFinite(minPrice) ? roundCurrency(minPrice) : null,
    currency,
  };
}

function getEventCapacity(event: DiscoveryEventRow) {
  if (event.totalCapacity !== null) {
    return event.totalCapacity;
  }

  const aggregatedCapacity = event.ticketClasses.reduce(
    (sum, ticketClass) => sum + ticketClass.capacity,
    0,
  );

  return aggregatedCapacity > 0 ? aggregatedCapacity : null;
}

export function computeReputationScore(input: {
  ratingAverage: number;
  ratingCount: number;
  attendanceRate: number;
}) {
  const ratingComponent = (input.ratingAverage / 5) * 0.6;
  const attendanceComponent = input.attendanceRate * 0.3;
  const confidenceComponent = Math.min(1, input.ratingCount / 30) * 0.1;

  return roundCurrency((ratingComponent + attendanceComponent + confidenceComponent) * 100);
}

export function computePlatformScore(input: {
  ratingAverage: number;
  popularityScore: number;
  attendanceRate: number;
  startAt: Date;
}) {
  const ratingComponent = (input.ratingAverage / 5) * 35;
  const popularityComponent = Math.log10(input.popularityScore + 1) * 25;
  const attendanceComponent = input.attendanceRate * 20;

  const hoursUntilStart = (input.startAt.getTime() - now().getTime()) / (60 * 60 * 1000);
  const recencyComponent =
    hoursUntilStart >= 0
      ? Math.max(0, 20 - Math.min(20, hoursUntilStart / 12))
      : Math.max(0, 6 - Math.min(6, Math.abs(hoursUntilStart) / 48));

  return roundCurrency(
    ratingComponent + popularityComponent + attendanceComponent + recencyComponent,
  );
}

export async function loadEventSignals(eventIds: string[]) {
  const signalMap = new Map<string, EventSignal>();

  if (eventIds.length === 0) {
    return signalMap;
  }

  const [feedbackAggregate, ticketAggregate] = await Promise.all([
    prisma.feedback.groupBy({
      by: ["eventId"],
      where: {
        eventId: {
          in: eventIds,
        },
      },
      _avg: {
        rating: true,
      },
      _count: {
        _all: true,
      },
    }),
    prisma.ticket.groupBy({
      by: ["eventId", "status"],
      where: {
        eventId: {
          in: eventIds,
        },
        status: {
          in: [TicketStatus.VALID, TicketStatus.USED],
        },
      },
      _count: {
        _all: true,
      },
    }),
  ]);

  for (const eventId of eventIds) {
    signalMap.set(eventId, {
      ratingAverage: 0,
      ratingCount: 0,
      soldTickets: 0,
      usedTickets: 0,
      attendanceRate: 0,
      popularityScore: 0,
      reputationScore: 0,
      platformScore: 0,
    });
  }

  for (const feedback of feedbackAggregate) {
    const signal = signalMap.get(feedback.eventId);

    if (!signal) {
      continue;
    }

    signal.ratingAverage = roundCurrency(feedback._avg.rating ?? 0);
    signal.ratingCount = feedback._count._all;
  }

  for (const ticket of ticketAggregate) {
    const signal = signalMap.get(ticket.eventId);

    if (!signal) {
      continue;
    }

    signal.soldTickets += ticket._count._all;

    if (ticket.status === TicketStatus.USED) {
      signal.usedTickets += ticket._count._all;
    }
  }

  for (const signal of signalMap.values()) {
    signal.popularityScore = signal.soldTickets;
    signal.attendanceRate =
      signal.soldTickets > 0 ? signal.usedTickets / signal.soldTickets : 0;
    signal.reputationScore = computeReputationScore({
      ratingAverage: signal.ratingAverage,
      ratingCount: signal.ratingCount,
      attendanceRate: signal.attendanceRate,
    });
  }

  return signalMap;
}

export function computeRelevanceScore(params: {
  event: DiscoveryEventRow;
  terms: string[];
  platformScore: number;
}) {
  const { event, terms } = params;

  if (terms.length === 0) {
    return params.platformScore;
  }

  const title = (event.title ?? "").toLowerCase();
  const category = (event.category ?? "").toLowerCase();
  const description = (event.description ?? "").toLowerCase();
  const location = `${event.venueName ?? ""} ${event.venueAddress ?? ""} ${event.organization.region}`.toLowerCase();
  const organizer = event.organization.displayName.toLowerCase();
  const combinedWords = uniqueStrings(
    tokenize(`${title} ${category} ${description} ${location} ${organizer} ${event.shareMessage ?? ""}`),
  );

  let matched = 0;
  let score = 0;

  for (const term of terms) {
    if (!term) {
      continue;
    }

    if (title.includes(term)) {
      matched += 1;
      score += 9;
      continue;
    }

    if (category.includes(term)) {
      matched += 1;
      score += 8;
      continue;
    }

    if (organizer.includes(term)) {
      matched += 1;
      score += 7;
      continue;
    }

    if (location.includes(term)) {
      matched += 1;
      score += 5;
      continue;
    }

    if (description.includes(term)) {
      matched += 1;
      score += 4;
      continue;
    }

    if (combinedWords.some((word) => isFuzzyMatch(term, word))) {
      matched += 1;
      score += 2;
    }
  }

  if (matched === 0) {
    return 0;
  }

  return roundCurrency(score + params.platformScore * 0.35);
}

export function toDiscoveryEventCard(params: {
  event: DiscoveryEventRow;
  signal: EventSignal;
  recommendationScore: number;
  relevanceScore: number;
}): DiscoveryEventCard {
  const { event, signal } = params;
  const { minPrice, currency } = getEventMinPrice(event);
  const totalCapacity = getEventCapacity(event);
  const remainingTickets =
    totalCapacity === null ? null : Math.max(0, totalCapacity - signal.soldTickets);
  const soldOut =
    event.ticketSalesPaused || (remainingTickets !== null && remainingTickets <= 0);

  return {
    id: event.id,
    title: event.title,
    slug: event.slug,
    category: event.category,
    description: event.description,
    coverImageUrl: event.coverImageUrl,
    galleryImages: parseGalleryImages(event.galleryImages),
    startAt: event.startAt.toISOString(),
    endAt: event.endAt.toISOString(),
    timezone: event.timezone,
    venueMode: event.venueMode,
    venueName: event.venueName,
    venueAddress: event.venueAddress,
    minPrice,
    currency,
    ratingAverage: signal.ratingAverage,
    ratingCount: signal.ratingCount,
    popularityScore: signal.popularityScore,
    attendanceRate: roundCurrency(signal.attendanceRate * 100),
    reputationScore: signal.reputationScore,
    recommendationScore: roundCurrency(
      Math.max(params.relevanceScore, params.recommendationScore),
    ),
    remainingTickets,
    soldOut,
    organizer: {
      id: event.organization.id,
      name: event.organization.displayName,
      region: event.organization.region,
    },
  };
}

export function compareBySort(
  sort: DiscoverySort,
  left: DiscoveryEventCard,
  right: DiscoveryEventCard,
) {
  if (sort === "date") {
    return new Date(left.startAt).getTime() - new Date(right.startAt).getTime();
  }

  if (sort === "popularity") {
    return right.popularityScore - left.popularityScore;
  }

  if (sort === "rating") {
    if (right.ratingAverage !== left.ratingAverage) {
      return right.ratingAverage - left.ratingAverage;
    }

    return right.ratingCount - left.ratingCount;
  }

  if (sort === "price") {
    const leftPrice = left.minPrice ?? Number.POSITIVE_INFINITY;
    const rightPrice = right.minPrice ?? Number.POSITIVE_INFINITY;
    return leftPrice - rightPrice;
  }

  if (right.recommendationScore !== left.recommendationScore) {
    return right.recommendationScore - left.recommendationScore;
  }

  return new Date(left.startAt).getTime() - new Date(right.startAt).getTime();
}

export function buildDiscoveryWhereClause(
  input: ParsedDiscoveryQueryInput,
): Prisma.EventWhereInput {
  const where: Prisma.EventWhereInput = {
    status: {
      in: [...DISCOVERY_LIST_STATUSES],
    },
    visibility: {
      in: [...DISCOVERY_VISIBILITY],
    },
    ticketSalesPaused: false,
  };

  if (input.category) {
    where.category = {
      equals: input.category,
      mode: "insensitive",
    };
  }

  if (input.eventType) {
    where.venueMode = input.eventType;
  }

  if (input.dateFrom || input.dateTo) {
    where.startAt = {
      ...(input.dateFrom ? { gte: input.dateFrom } : {}),
      ...(input.dateTo ? { lte: input.dateTo } : {}),
    };
  }

  const andClauses: Prisma.EventWhereInput[] = [];

  if (input.location) {
    andClauses.push({
      OR: [
        {
          venueName: {
            contains: input.location,
            mode: "insensitive",
          },
        },
        {
          venueAddress: {
            contains: input.location,
            mode: "insensitive",
          },
        },
        {
          organization: {
            region: {
              contains: input.location,
              mode: "insensitive",
            },
          },
        },
      ],
    });
  }

  if (input.organizer) {
    andClauses.push({
      organization: {
        displayName: {
          contains: input.organizer,
          mode: "insensitive",
        },
      },
    });
  }

  if (input.minPrice !== undefined || input.maxPrice !== undefined) {
    andClauses.push({
      ticketClasses: {
        some: {
          ...(input.minPrice !== undefined ? { price: { gte: input.minPrice } } : {}),
          ...(input.maxPrice !== undefined ? { price: { lte: input.maxPrice } } : {}),
        },
      },
    });
  }

  if (andClauses.length > 0) {
    where.AND = andClauses;
  }

  return where;
}

export function filterAndRankDiscoveryEvents(params: {
  events: DiscoveryEventRow[];
  signalMap: Map<string, EventSignal>;
  parsedInput: ParsedDiscoveryQueryInput;
}) {
  const { events, signalMap, parsedInput } = params;
  const queryTermSeed = parsedInput.q ? [parsedInput.q] : [];
  const normalizedTerms = uniqueStrings(queryTermSeed.flatMap((term) => expandSearchTerms(term)));

  const cards: DiscoveryEventCard[] = [];

  for (const event of events) {
    if (
      parsedInput.category &&
      (event.category ?? "").trim().toLowerCase() !== parsedInput.category.toLowerCase()
    ) {
      continue;
    }

    const signal = signalMap.get(event.id) ?? {
      ratingAverage: 0,
      ratingCount: 0,
      soldTickets: 0,
      usedTickets: 0,
      attendanceRate: 0,
      popularityScore: 0,
      reputationScore: 0,
      platformScore: 0,
    };

    signal.platformScore = computePlatformScore({
      ratingAverage: signal.ratingAverage,
      popularityScore: signal.popularityScore,
      attendanceRate: signal.attendanceRate,
      startAt: event.startAt,
    });

    const relevanceScore = computeRelevanceScore({
      event,
      terms: normalizedTerms,
      platformScore: signal.platformScore,
    });

    if (normalizedTerms.length > 0 && relevanceScore <= 0) {
      continue;
    }

    const card = toDiscoveryEventCard({
      event,
      signal,
      recommendationScore: signal.platformScore,
      relevanceScore,
    });

    if (parsedInput.minRating !== undefined && card.ratingAverage < parsedInput.minRating) {
      continue;
    }

    if (parsedInput.availability === "AVAILABLE" && card.soldOut) {
      continue;
    }

    if (parsedInput.availability === "SOLD_OUT" && !card.soldOut) {
      continue;
    }

    if (parsedInput.minPrice !== undefined && (card.minPrice ?? 0) < parsedInput.minPrice) {
      continue;
    }

    if (
      parsedInput.maxPrice !== undefined &&
      card.minPrice !== null &&
      card.minPrice > parsedInput.maxPrice
    ) {
      continue;
    }

    cards.push(card);
  }

  cards.sort((left, right) => compareBySort(parsedInput.sort, left, right));

  return {
    cards,
    normalizedTerms,
  };
}

export async function loadDiscoveryEvents(input: ParsedDiscoveryQueryInput) {
  const candidateTake = Math.min(400, Math.max(input.pageSize * 8, 120));

  return prisma.event.findMany({
    where: buildDiscoveryWhereClause(input),
    include: {
      organization: {
        select: {
          id: true,
          displayName: true,
          region: true,
        },
      },
      ticketClasses: {
        select: {
          id: true,
          name: true,
          type: true,
          price: true,
          currency: true,
          capacity: true,
          salesStartAt: true,
          salesEndAt: true,
        },
      },
    },
    orderBy: {
      startAt: "asc",
    },
    take: candidateTake,
  });
}

export async function getUserBehaviorProfile(userId: string): Promise<UserBehaviorProfile> {
  const [tickets, feedbacks] = await Promise.all([
    prisma.ticket.findMany({
      where: {
        OR: [{ ownerId: userId }, { attendeeId: userId }],
        status: {
          in: [TicketStatus.VALID, TicketStatus.USED],
        },
      },
      select: {
        eventId: true,
        event: {
          select: {
            orgId: true,
            venueMode: true,
            title: true,
            description: true,
          },
        },
      },
      take: 200,
    }),
    prisma.feedback.findMany({
      where: {
        userId,
      },
      select: {
        tags: true,
      },
      take: 100,
    }),
  ]);

  const engagedEventIds = new Set<string>();
  const preferredVenueModes = new Map<VenueMode, number>();
  const preferredOrganizerIds = new Set<string>();
  const interestTokens = new Set<string>();

  for (const ticket of tickets) {
    engagedEventIds.add(ticket.eventId);
    preferredOrganizerIds.add(ticket.event.orgId);

    const existingModeWeight = preferredVenueModes.get(ticket.event.venueMode) ?? 0;
    preferredVenueModes.set(ticket.event.venueMode, existingModeWeight + 1);

    for (const token of tokenize(`${ticket.event.title} ${ticket.event.description ?? ""}`)) {
      interestTokens.add(token);
    }
  }

  for (const feedback of feedbacks) {
    if (!Array.isArray(feedback.tags)) {
      continue;
    }

    for (const value of feedback.tags) {
      if (typeof value !== "string") {
        continue;
      }

      for (const token of tokenize(value)) {
        interestTokens.add(token);
      }
    }
  }

  return {
    engagedEventIds,
    preferredVenueModes,
    preferredOrganizerIds,
    interestTokens,
  };
}

export function scoreRecommendation(
  event: DiscoveryEventRow,
  card: DiscoveryEventCard,
  profile: UserBehaviorProfile | null,
) {
  let score = card.recommendationScore;
  const reasons: string[] = [];

  if (!profile) {
    if (card.ratingAverage >= 4) {
      reasons.push("High attendee rating");
    }

    if (card.popularityScore > 0) {
      reasons.push("Popular event in the platform");
    }

    return {
      score,
      reasons,
    };
  }

  if (profile.engagedEventIds.has(event.id)) {
    score -= 20;
    reasons.push("Already in your attended or purchased history");
  }

  const venueModeWeight = profile.preferredVenueModes.get(event.venueMode) ?? 0;

  if (venueModeWeight > 0) {
    score += Math.min(14, venueModeWeight * 2);
    reasons.push(`Matches your ${event.venueMode.toLowerCase()} event preference`);
  }

  if (profile.preferredOrganizerIds.has(event.orgId)) {
    score += 10;
    reasons.push("From an organizer you have engaged with");
  }

  const eventTokens = new Set(
    tokenize(
      `${event.title} ${event.category ?? ""} ${event.description ?? ""} ${event.venueName ?? ""} ${event.venueAddress ?? ""}`,
    ),
  );
  let tokenOverlap = 0;

  for (const token of profile.interestTokens) {
    if (eventTokens.has(token)) {
      tokenOverlap += 1;
    }
  }

  if (tokenOverlap > 0) {
    score += Math.min(18, tokenOverlap * 3);
    reasons.push("Aligned with your historical interests");
  }

  if (reasons.length === 0) {
    reasons.push("Strong platform quality and engagement signals");
  }

  return {
    score: roundCurrency(score),
    reasons,
  };
}

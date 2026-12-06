import { EventStatus, ReservationStatus, TicketStatus } from "@prisma/client";
import { getServerSessionOrNull } from "@/core/auth/session";
import { prisma } from "@/core/db/prisma";
import { DiscoveryDomainError } from "@/domains/discovery/errors";
import {
  buildEventFeedbackState,
  getEventReputationSnapshot,
} from "@/domains/discovery/feedback";
import { parseVenueLayout } from "@/domains/events/venue-layout";
import { evaluateTicketClassAvailability } from "@/domains/ticketing/availability";
import {
  computePlatformScore,
  expandSearchTerms,
  filterAndRankDiscoveryEvents,
  getUserBehaviorProfile,
  isFuzzyMatch,
  loadDiscoveryEvents,
  loadEventSignals,
  scoreRecommendation,
  toDiscoveryEventCard,
  tokenize,
} from "@/domains/discovery/ranking";
import {
  DISCOVERY_DETAIL_STATUSES,
  DISCOVERY_LIST_STATUSES,
  DISCOVERY_VISIBILITY,
  SEARCH_SYNONYMS,
  now,
  parseDiscoveryQueryInput,
  parseFeedbackQueryInput,
  parseGalleryImages,
  parseRecommendationInput,
  parseSuggestionInput,
  roundCurrency,
  toNumber,
} from "@/domains/discovery/schemas";
import type {
  DiscoverableEventDetail,
  DiscoveryAvailabilitySnapshot,
  DiscoveryListResult,
  DiscoveryQueryInput,
  DiscoveryRecommendationInput,
  DiscoveryRecommendationResult,
  DiscoverySuggestionInput,
} from "@/domains/discovery/types";

export function paginateDiscoveryCards<T>(
  cards: T[],
  requestedPage: number,
  pageSize: number,
) {
  const total = cards.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const startIndex = (page - 1) * pageSize;

  return {
    items: cards.slice(startIndex, startIndex + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function listDiscoverableEvents(
  input: DiscoveryQueryInput,
): Promise<DiscoveryListResult> {
  const parsedInput = parseDiscoveryQueryInput(input);
  const events = await loadDiscoveryEvents(parsedInput);
  const signalMap = await loadEventSignals(events.map((event) => event.id));

  const { cards, normalizedTerms } = filterAndRankDiscoveryEvents({
    events,
    signalMap,
    parsedInput,
  });

  const { items: pageItems, total, page, pageSize } = paginateDiscoveryCards(
    cards,
    parsedInput.page,
    parsedInput.pageSize,
  );

  return {
    items: pageItems,
    total,
    page,
    pageSize,
    query: {
      sort: parsedInput.sort,
      normalizedTerms,
    },
  };
}

export async function getEventAvailabilitySnapshot(
  eventId: string,
): Promise<DiscoveryAvailabilitySnapshot> {
  const [event, soldTickets, activeHolds] = await Promise.all([
    prisma.event.findFirst({
      where: {
        id: eventId,
        visibility: {
          in: [...DISCOVERY_VISIBILITY],
        },
        status: {
          in: [...DISCOVERY_DETAIL_STATUSES],
        },
      },
      include: {
        ticketClasses: {
          select: {
            capacity: true,
          },
        },
      },
    }),
    prisma.ticket.count({
      where: {
        eventId,
        status: {
          in: [TicketStatus.VALID, TicketStatus.USED],
        },
      },
    }),
    prisma.reservationItem.aggregate({
      where: {
        reservation: {
          eventId,
          status: ReservationStatus.PENDING,
          expiresAt: {
            gt: now(),
          },
        },
      },
      _sum: {
        quantity: true,
      },
    }),
  ]);

  if (!event) {
    throw new DiscoveryDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  const totalCapacity =
    event.totalCapacity ??
    (() => {
      const summed = event.ticketClasses.reduce(
        (sum, ticketClass) => sum + ticketClass.capacity,
        0,
      );
      return summed > 0 ? summed : null;
    })();
  const activeHoldCount = activeHolds._sum.quantity ?? 0;
  const remainingTickets =
    totalCapacity === null
      ? null
      : Math.max(0, totalCapacity - soldTickets - activeHoldCount);
  const soldOut =
    event.ticketSalesPaused ||
    (remainingTickets !== null && remainingTickets <= 0) ||
    event.status === EventStatus.CANCELLED;

  const displayLabel = soldOut
    ? "Sold out"
    : remainingTickets === null
      ? "Tickets available"
      : `${remainingTickets} tickets left`;

  return {
    eventId,
    updatedAt: now().toISOString(),
    totalCapacity,
    soldTickets,
    activeHolds: activeHoldCount,
    remainingTickets,
    soldOut,
    ticketSalesPaused: event.ticketSalesPaused,
    displayLabel,
  };
}

export async function getDiscoverableEventDetail(
  eventId: string,
): Promise<DiscoverableEventDetail | null> {
  const event = await prisma.event.findFirst({
    where: {
      id: eventId,
      visibility: {
        in: [...DISCOVERY_VISIBILITY],
      },
      status: {
        in: [...DISCOVERY_DETAIL_STATUSES],
      },
    },
    include: {
      organization: {
        select: {
          id: true,
          displayName: true,
          region: true,
        },
      },
      eventSessions: {
        where: {
          status: {
            not: "CANCELLED",
          },
        },
        select: {
          id: true,
          title: true,
          startAt: true,
          endAt: true,
          room: true,
        },
        orderBy: {
          startAt: "asc",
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
          perOrderLimit: true,
          hidden: true,
          salesStartAt: true,
          salesEndAt: true,
        },
        orderBy: {
          price: "asc",
        },
      },
    },
  });

  if (!event) {
    return null;
  }

  const session = await getServerSessionOrNull().catch(() => null);

  const [availability, feedbackState, reputation, soldByTier, holdsByTier] = await Promise.all([
    getEventAvailabilitySnapshot(event.id),
    buildEventFeedbackState(
      event.id,
      session?.user.id ?? null,
      parseFeedbackQueryInput(undefined),
    ),
    getEventReputationSnapshot(event.id),
    prisma.ticket.groupBy({
      by: ["ticketClassId"],
      where: {
        eventId: event.id,
        status: {
          in: [TicketStatus.VALID, TicketStatus.USED],
        },
      },
      _count: {
        _all: true,
      },
    }),
    prisma.reservationItem.groupBy({
      by: ["ticketClassId"],
      where: {
        reservation: {
          eventId: event.id,
          status: ReservationStatus.PENDING,
          expiresAt: {
            gt: now(),
          },
        },
      },
      _sum: {
        quantity: true,
      },
    }),
  ]);

  const soldCountMap = new Map(
    soldByTier.map((row) => [row.ticketClassId, row._count._all]),
  );
  const holdCountMap = new Map(
    holdsByTier.map((row) => [row.ticketClassId, row._sum.quantity ?? 0]),
  );
  const evaluationTime = now();

  return {
    id: event.id,
    title: event.title,
    category: event.category,
    description: event.description,
    coverImageUrl: event.coverImageUrl,
    galleryImages: parseGalleryImages(event.galleryImages),
    venueMode: event.venueMode,
    venueName: event.venueName,
    venueAddress: event.venueAddress,
    virtualMeetingUrl: event.virtualMeetingUrl,
    venueLayout: parseVenueLayout(event.venueLayout),
    startAt: event.startAt.toISOString(),
    endAt: event.endAt.toISOString(),
    timezone: event.timezone,
    visibility: event.visibility as "PUBLIC" | "UNLISTED",
    organizer: {
      id: event.organization.id,
      name: event.organization.displayName,
      region: event.organization.region,
    },
    sessions: event.eventSessions.map((sessionItem) => ({
      id: sessionItem.id,
      title: sessionItem.title,
      startAt: sessionItem.startAt.toISOString(),
      endAt: sessionItem.endAt.toISOString(),
      room: sessionItem.room,
    })),
    ticketClasses: event.ticketClasses.map((ticketClass) => {
      const soldCount = soldCountMap.get(ticketClass.id) ?? 0;
      const activeHoldCount = holdCountMap.get(ticketClass.id) ?? 0;
      const evaluation = evaluateTicketClassAvailability(
        {
          status: event.status,
          ticketSalesPaused: event.ticketSalesPaused,
          endAt: event.endAt,
          remainingTickets: availability.remainingTickets,
        },
        {
          id: ticketClass.id,
          name: ticketClass.name,
          capacity: ticketClass.capacity,
          perOrderLimit: ticketClass.perOrderLimit,
          salesStartAt: ticketClass.salesStartAt,
          salesEndAt: ticketClass.salesEndAt,
          soldCount,
          activeHoldCount,
        },
        evaluationTime,
      );

      return {
        id: ticketClass.id,
        name: ticketClass.name,
        type: ticketClass.type,
        price: roundCurrency(toNumber(ticketClass.price)),
        currency: ticketClass.currency,
        salesStartAt: ticketClass.salesStartAt.toISOString(),
        salesEndAt: ticketClass.salesEndAt.toISOString(),
        capacity: ticketClass.capacity,
        perOrderLimit: ticketClass.perOrderLimit,
        hidden: ticketClass.hidden,
        soldCount,
        activeHoldCount,
        remaining: evaluation.remaining,
        maxOrderQuantity: evaluation.maxOrderQuantity,
        salesStatus: evaluation.status,
        isAvailable: evaluation.isAvailable,
        unavailableReason: evaluation.reason,
      };
    }),
    availability,
    feedbackSummary: feedbackState.feedbackSummary,
    feedbackEligibility: feedbackState.feedbackEligibility,
    feedbackEntries: feedbackState.entries,
    feedbackEntryPagination: feedbackState.entryPagination,
    viewerFeedback: feedbackState.viewerFeedback,
    reputation,
  };
}

export async function getDiscoverySuggestions(input: DiscoverySuggestionInput) {
  const parsedInput = parseSuggestionInput(input);

  if (!parsedInput.q) {
    return {
      suggestions: [],
      normalizedTerms: [],
    };
  }

  const normalizedQuery = parsedInput.q.toLowerCase();
  const expandedTerms = expandSearchTerms(parsedInput.q);

  const events = await prisma.event.findMany({
    where: {
      status: {
        in: [...DISCOVERY_LIST_STATUSES],
      },
      visibility: {
        in: [...DISCOVERY_VISIBILITY],
      },
      OR: [
        {
          title: {
            contains: parsedInput.q,
            mode: "insensitive",
          },
        },
        {
          category: {
            contains: parsedInput.q,
            mode: "insensitive",
          },
        },
        {
          organization: {
            displayName: {
              contains: parsedInput.q,
              mode: "insensitive",
            },
          },
        },
      ],
    },
    select: {
      title: true,
      category: true,
      organization: {
        select: {
          displayName: true,
        },
      },
    },
    take: 40,
  });

  const phraseSet = new Set<string>();

  for (const event of events) {
    phraseSet.add(event.title);
    phraseSet.add(event.organization.displayName);
    if (event.category) {
      phraseSet.add(event.category);
    }
  }

  for (const term of expandedTerms) {
    if (term.startsWith(normalizedQuery) || normalizedQuery.startsWith(term)) {
      phraseSet.add(term);
    }

    for (const [root, synonyms] of Object.entries(SEARCH_SYNONYMS)) {
      if (root.startsWith(normalizedQuery)) {
        phraseSet.add(root);
      }

      if (root === term) {
        for (const synonym of synonyms) {
          phraseSet.add(synonym);
        }
      }
    }
  }

  const scored = Array.from(phraseSet)
    .map((phrase) => {
      const normalizedPhrase = phrase.toLowerCase();
      let score = 0;

      if (normalizedPhrase.startsWith(normalizedQuery)) {
        score += 5;
      } else if (normalizedPhrase.includes(normalizedQuery)) {
        score += 3;
      }

      const phraseTokens = tokenize(normalizedPhrase);

      if (phraseTokens.some((token) => isFuzzyMatch(normalizedQuery, token))) {
        score += 2;
      }

      for (const term of expandedTerms) {
        if (normalizedPhrase.includes(term)) {
          score += 1;
        }
      }

      return {
        phrase,
        score,
      };
    })
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score || left.phrase.localeCompare(right.phrase))
    .slice(0, parsedInput.limit)
    .map((item) => item.phrase);

  return {
    suggestions: scored,
    normalizedTerms: expandedTerms,
  };
}

export async function getDiscoveryRecommendations(
  input: DiscoveryRecommendationInput,
): Promise<DiscoveryRecommendationResult> {
  const parsedInput = parseRecommendationInput(input);
  const session = await getServerSessionOrNull().catch(() => null);

  const events = await prisma.event.findMany({
    where: {
      status: {
        in: [...DISCOVERY_LIST_STATUSES],
      },
      visibility: {
        in: [...DISCOVERY_VISIBILITY],
      },
      ticketSalesPaused: false,
    },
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
    take: 180,
  });

  const signalMap = await loadEventSignals(events.map((event) => event.id));
  const profile = session ? await getUserBehaviorProfile(session.user.id) : null;
  const recommendations = events
    .map((event) => {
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

      const card = toDiscoveryEventCard({
        event,
        signal,
        recommendationScore: signal.platformScore,
        relevanceScore: signal.platformScore,
      });
      const scored = scoreRecommendation(event, card, profile);

      return {
        event: {
          ...card,
          recommendationScore: scored.score,
        },
        reasons: scored.reasons,
      };
    })
    .filter((item) => !item.event.soldOut)
    .sort((left, right) => right.event.recommendationScore - left.event.recommendationScore)
    .slice(0, parsedInput.limit);

  return {
    recommendations,
    personalized: Boolean(profile && profile.interestTokens.size > 0),
  };
}

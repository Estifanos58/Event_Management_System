import {
  EventStatus,
  Prisma,
  RiskSeverity,
  RiskStatus,
  Role,
  ScopeType,
  TicketStatus,
} from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { getServerSessionOrNull } from "@/core/auth/session";
import { prisma } from "@/core/db/prisma";
import { DiscoveryDomainError } from "@/domains/discovery/errors";
import {
  computeReputationScore,
  loadEventSignals,
} from "@/domains/discovery/ranking";
import {
  DISCOVERY_DETAIL_STATUSES,
  DISCOVERY_VISIBILITY,
  DUPLICATE_REVIEW_THRESHOLD,
  DUPLICATE_REVIEW_WINDOW_MS,
  FEEDBACK_BURST_LIMIT,
  FEEDBACK_BURST_WINDOW_MS,
  FEEDBACK_RATE_LIMIT_COUNT,
  FEEDBACK_RATE_LIMIT_WINDOW_MS,
  RATING_CLUSTER_MIN_COUNT,
  RATING_CLUSTER_RATIO,
  RATING_CLUSTER_WINDOW_MS,
  now,
  parseFeedbackInput,
  parseFeedbackQueryInput,
  roundCurrency,
} from "@/domains/discovery/schemas";
import type {
  DiscoveryEventFeedbackState,
  DiscoveryFeedbackEligibility,
  DiscoveryFeedbackEntry,
  DiscoveryFeedbackInput,
  DiscoveryFeedbackQueryInput,
  DiscoveryFeedbackSummary,
  EventReputationSnapshot,
} from "@/domains/discovery/types";
import { findBlockingUserBanForOrganization } from "@/domains/moderation/service";

type FeedbackEntryRow = Prisma.FeedbackGetPayload<{
  select: {
    id: true;
    userId: true;
    rating: true;
    reviewText: true;
    createdAt: true;
    user: {
      select: {
        id: true;
        name: true;
        image: true;
      };
    };
  };
}>;

function normalizeReviewText(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getDominantRatingRatio(ratings: number[]) {
  if (ratings.length === 0) {
    return 0;
  }

  const distribution = new Map<number, number>();

  for (const rating of ratings) {
    distribution.set(rating, (distribution.get(rating) ?? 0) + 1);
  }

  let dominantCount = 0;

  for (const count of distribution.values()) {
    if (count > dominantCount) {
      dominantCount = count;
    }
  }

  return dominantCount / ratings.length;
}

async function createDiscoveryRiskCaseIfMissing(input: {
  eventId: string;
  organizationId: string;
  source: string;
  severity: RiskSeverity;
  createdBy: string;
}) {
  const existingRiskCase = await prisma.riskCase.findFirst({
    where: {
      eventId: input.eventId,
      source: input.source,
      status: {
        in: [RiskStatus.OPEN, RiskStatus.INVESTIGATING],
      },
      createdAt: {
        gte: new Date(Date.now() - 24 * 60 * 60 * 1000),
      },
    },
    select: {
      id: true,
    },
  });

  if (existingRiskCase) {
    return existingRiskCase;
  }

  return prisma.riskCase.create({
    data: {
      scopeType: ScopeType.EVENT,
      scopeId: input.eventId,
      source: input.source,
      severity: input.severity,
      status: RiskStatus.OPEN,
      eventId: input.eventId,
      organizationId: input.organizationId,
      createdBy: input.createdBy,
    },
    select: {
      id: true,
    },
  });
}

async function enforceFeedbackSafetyGuards(
  eventId: string,
  userId: string,
  input: {
    rating: number;
    reviewText?: string;
  },
) {
  const event = await prisma.event.findUnique({
    where: {
      id: eventId,
    },
    select: {
      id: true,
      orgId: true,
      createdBy: true,
    },
  });

  if (!event) {
    throw new DiscoveryDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  const organizerBinding = await prisma.roleBinding.findFirst({
    where: {
      userId,
      role: Role.ORGANIZER,
      OR: [
        {
          scopeType: ScopeType.EVENT,
          scopeId: eventId,
        },
        {
          scopeType: ScopeType.ORGANIZATION,
          scopeId: event.orgId,
        },
      ],
    },
    select: {
      id: true,
    },
  });

  if (event.createdBy === userId || organizerBinding) {
    throw new DiscoveryDomainError(
      403,
      "SELF_REVIEW_FORBIDDEN",
      "Organizers cannot submit feedback on their own events.",
    );
  }

  const [recentFeedbackAuditCount, recentFeedbackCount] = await Promise.all([
    prisma.auditEvent.count({
      where: {
        actorId: userId,
        action: {
          in: ["feedback.submitted", "feedback.updated"],
        },
        createdAt: {
          gte: new Date(Date.now() - FEEDBACK_RATE_LIMIT_WINDOW_MS),
        },
      },
    }),
    prisma.feedback.count({
      where: {
        userId,
        createdAt: {
          gte: new Date(Date.now() - FEEDBACK_BURST_WINDOW_MS),
        },
      },
    }),
  ]);

  if (recentFeedbackAuditCount >= FEEDBACK_RATE_LIMIT_COUNT) {
    throw new DiscoveryDomainError(
      429,
      "RATE_LIMITED",
      "Feedback submission rate limit exceeded. Please wait before posting again.",
    );
  }

  if (recentFeedbackCount >= FEEDBACK_BURST_LIMIT) {
    await createDiscoveryRiskCaseIfMissing({
      eventId,
      organizationId: event.orgId,
      source: "REVIEW_SPAM_BURST",
      severity: RiskSeverity.HIGH,
      createdBy: userId,
    });

    throw new DiscoveryDomainError(
      429,
      "RATE_LIMITED",
      "Feedback posting velocity appears abusive. Please try again later.",
    );
  }

  if (input.reviewText) {
    const normalizedIncomingReview = normalizeReviewText(input.reviewText);

    if (normalizedIncomingReview.length >= 12) {
      const recentEventReviews = await prisma.feedback.findMany({
        where: {
          eventId,
          reviewText: {
            not: null,
          },
          createdAt: {
            gte: new Date(Date.now() - DUPLICATE_REVIEW_WINDOW_MS),
          },
        },
        select: {
          userId: true,
          reviewText: true,
        },
        orderBy: {
          createdAt: "desc",
        },
        take: 200,
      });

      let duplicateReviewCount = 0;

      for (const review of recentEventReviews) {
        if (review.userId === userId || !review.reviewText) {
          continue;
        }

        if (normalizeReviewText(review.reviewText) === normalizedIncomingReview) {
          duplicateReviewCount += 1;
        }
      }

      if (duplicateReviewCount >= DUPLICATE_REVIEW_THRESHOLD) {
        await createDiscoveryRiskCaseIfMissing({
          eventId,
          organizationId: event.orgId,
          source: "REVIEW_TEXT_DUPLICATION",
          severity: RiskSeverity.MEDIUM,
          createdBy: userId,
        });

        throw new DiscoveryDomainError(
          422,
          "SPAM_DETECTED",
          "Review text appears duplicated across multiple submissions.",
        );
      }
    }
  }

  const recentEventRatings = await prisma.feedback.findMany({
    where: {
      eventId,
      createdAt: {
        gte: new Date(Date.now() - RATING_CLUSTER_WINDOW_MS),
      },
    },
    select: {
      rating: true,
    },
    orderBy: {
      createdAt: "desc",
    },
    take: 200,
  });

  const ratingSeries = [...recentEventRatings.map((feedback) => feedback.rating), input.rating];
  const dominantRatingRatio = getDominantRatingRatio(ratingSeries);

  if (
    ratingSeries.length >= RATING_CLUSTER_MIN_COUNT &&
    dominantRatingRatio >= RATING_CLUSTER_RATIO
  ) {
    await createDiscoveryRiskCaseIfMissing({
      eventId,
      organizationId: event.orgId,
      source: "RATING_MANIPULATION_CLUSTER",
      severity: RiskSeverity.HIGH,
      createdBy: userId,
    });
  }
}

async function getFeedbackEligibilityForUser(
  eventId: string,
  userId: string,
): Promise<DiscoveryFeedbackEligibility> {
  const [event, usedTicket, existingFeedback] = await Promise.all([
    prisma.event.findUnique({
      where: {
        id: eventId,
      },
      select: {
        id: true,
        orgId: true,
        status: true,
        endAt: true,
      },
    }),
    prisma.ticket.findFirst({
      where: {
        eventId,
        status: TicketStatus.USED,
        OR: [{ ownerId: userId }, { attendeeId: userId }],
      },
      select: {
        id: true,
      },
    }),
    prisma.feedback.findUnique({
      where: {
        eventId_userId: {
          eventId,
          userId,
        },
      },
      select: {
        id: true,
      },
    }),
  ]);

  if (!event) {
    throw new DiscoveryDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  const blockingBan = await findBlockingUserBanForOrganization(event.orgId, userId);

  if (blockingBan) {
    return {
      eligible: false,
      reasonCode: "BANNED",
      reason: "You are currently restricted from posting feedback for this event.",
      alreadySubmitted: Boolean(existingFeedback),
    };
  }

  if (
    event.endAt.getTime() > now().getTime() &&
    event.status !== EventStatus.COMPLETED &&
    event.status !== EventStatus.ARCHIVED
  ) {
    return {
      eligible: false,
      reasonCode: "EVENT_NOT_COMPLETED",
      reason: "Feedback can be submitted only after the event has concluded.",
      alreadySubmitted: Boolean(existingFeedback),
    };
  }

  if (!usedTicket) {
    return {
      eligible: false,
      reasonCode: "ATTENDANCE_REQUIRED",
      reason: "Only attendees with redeemed tickets can submit feedback.",
      alreadySubmitted: Boolean(existingFeedback),
    };
  }

  return {
    eligible: true,
    reasonCode: "ELIGIBLE",
    reason: existingFeedback
      ? "You have already submitted feedback and can update it."
      : "You are eligible to submit feedback.",
    alreadySubmitted: Boolean(existingFeedback),
  };
}

async function getFeedbackSummary(eventId: string): Promise<DiscoveryFeedbackSummary> {
  const [aggregate, feedbacks] = await Promise.all([
    prisma.feedback.aggregate({
      where: {
        eventId,
      },
      _avg: {
        rating: true,
      },
      _count: {
        _all: true,
      },
    }),
    prisma.feedback.findMany({
      where: {
        eventId,
      },
      select: {
        tags: true,
      },
      take: 200,
      orderBy: {
        createdAt: "desc",
      },
    }),
  ]);

  const tagCountMap = new Map<string, number>();

  for (const feedback of feedbacks) {
    if (!Array.isArray(feedback.tags)) {
      continue;
    }

    for (const value of feedback.tags) {
      if (typeof value !== "string") {
        continue;
      }

      const normalizedTag = value.trim().toLowerCase();

      if (!normalizedTag) {
        continue;
      }

      tagCountMap.set(normalizedTag, (tagCountMap.get(normalizedTag) ?? 0) + 1);
    }
  }

  const tagFrequency = Array.from(tagCountMap.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((left, right) => right.count - left.count)
    .slice(0, 10);

  return {
    eventId,
    ratingAverage: roundCurrency(aggregate._avg.rating ?? 0),
    ratingCount: aggregate._count._all,
    tagFrequency,
  };
}

function toDiscoveryFeedbackEntry(feedback: FeedbackEntryRow): DiscoveryFeedbackEntry {
  return {
    id: feedback.id,
    userId: feedback.userId,
    userName: feedback.user.name,
    userImageUrl: feedback.user.image,
    rating: feedback.rating,
    reviewText: feedback.reviewText,
    createdAt: feedback.createdAt.toISOString(),
  };
}

async function listEventFeedbackEntriesPage(
  eventId: string,
  input: { page: number; pageSize: number },
) {
  const total = await prisma.feedback.count({
    where: {
      eventId,
    },
  });

  const totalPages = Math.max(1, Math.ceil(total / input.pageSize));
  const page = Math.min(input.page, totalPages);
  const skip = (page - 1) * input.pageSize;

  const feedbacks = await prisma.feedback.findMany({
    where: {
      eventId,
    },
    select: {
      id: true,
      userId: true,
      rating: true,
      reviewText: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          name: true,
          image: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    skip,
    take: input.pageSize,
  });

  return {
    entries: feedbacks.map((feedback) => toDiscoveryFeedbackEntry(feedback)),
    page,
    pageSize: input.pageSize,
    total,
    totalPages,
  };
}

async function getViewerFeedbackEntry(
  eventId: string,
  userId: string,
): Promise<DiscoveryFeedbackEntry | null> {
  const feedback = await prisma.feedback.findUnique({
    where: {
      eventId_userId: {
        eventId,
        userId,
      },
    },
    select: {
      id: true,
      userId: true,
      rating: true,
      reviewText: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          name: true,
          image: true,
        },
      },
    },
  });

  return feedback ? toDiscoveryFeedbackEntry(feedback) : null;
}

export async function buildEventFeedbackState(
  eventId: string,
  userId: string | null,
  query: { page: number; pageSize: number },
): Promise<DiscoveryEventFeedbackState> {
  const [feedbackSummary, entriesPage] = await Promise.all([
    getFeedbackSummary(eventId),
    listEventFeedbackEntriesPage(eventId, query),
  ]);

  if (!userId) {
    return {
      feedbackSummary,
      feedbackEligibility: {
        eligible: false,
        reasonCode: "SIGN_IN_REQUIRED",
        reason: "Sign in to check feedback eligibility.",
        alreadySubmitted: false,
      },
      entries: entriesPage.entries,
      entryPagination: {
        page: entriesPage.page,
        pageSize: entriesPage.pageSize,
        total: entriesPage.total,
        totalPages: entriesPage.totalPages,
      },
      viewerFeedback: null,
    };
  }

  const [feedbackEligibility, viewerFeedback] = await Promise.all([
    getFeedbackEligibilityForUser(eventId, userId),
    getViewerFeedbackEntry(eventId, userId),
  ]);

  return {
    feedbackSummary,
    feedbackEligibility,
    entries: entriesPage.entries,
    entryPagination: {
      page: entriesPage.page,
      pageSize: entriesPage.pageSize,
      total: entriesPage.total,
      totalPages: entriesPage.totalPages,
    },
    viewerFeedback,
  };
}

export async function getEventReputationSnapshot(
  eventId: string,
): Promise<EventReputationSnapshot> {
  const event = await prisma.event.findUnique({
    where: {
      id: eventId,
    },
    select: {
      id: true,
      orgId: true,
    },
  });

  if (!event) {
    throw new DiscoveryDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  const eventSignalMap = await loadEventSignals([eventId]);
  const eventSignal = eventSignalMap.get(eventId) ?? {
    ratingAverage: 0,
    ratingCount: 0,
    soldTickets: 0,
    usedTickets: 0,
    attendanceRate: 0,
    popularityScore: 0,
    reputationScore: 0,
    platformScore: 0,
  };

  const [organizerRatingAggregate, organizerTicketAggregate] = await Promise.all([
    prisma.feedback.aggregate({
      where: {
        event: {
          orgId: event.orgId,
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
      by: ["status"],
      where: {
        event: {
          orgId: event.orgId,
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

  let organizerSold = 0;
  let organizerUsed = 0;

  for (const item of organizerTicketAggregate) {
    organizerSold += item._count._all;

    if (item.status === TicketStatus.USED) {
      organizerUsed += item._count._all;
    }
  }

  const organizerAttendanceRate = organizerSold > 0 ? organizerUsed / organizerSold : 0;
  const organizerReputationScore = computeReputationScore({
    ratingAverage: roundCurrency(organizerRatingAggregate._avg.rating ?? 0),
    ratingCount: organizerRatingAggregate._count._all,
    attendanceRate: organizerAttendanceRate,
  });

  return {
    eventId,
    eventReputationScore: eventSignal.reputationScore,
    organizerReputationScore,
    ratingAverage: eventSignal.ratingAverage,
    ratingCount: eventSignal.ratingCount,
    attendanceRate: roundCurrency(eventSignal.attendanceRate * 100),
  };
}

export async function getEventFeedbackStatus(
  eventId: string,
  query?: DiscoveryFeedbackQueryInput,
) {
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
    select: {
      id: true,
    },
  });

  if (!event) {
    throw new DiscoveryDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  const session = await getServerSessionOrNull().catch(() => null);

  return buildEventFeedbackState(
    eventId,
    session?.user.id ?? null,
    parseFeedbackQueryInput(query),
  );
}

export async function submitEventFeedback(
  eventId: string,
  input: DiscoveryFeedbackInput,
) {
  const parsedInput = parseFeedbackInput(input);
  const session = await getServerSessionOrNull();

  if (!session) {
    throw new DiscoveryDomainError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  const [event, eligibility] = await Promise.all([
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
      select: {
        id: true,
      },
    }),
    getFeedbackEligibilityForUser(eventId, session.user.id),
  ]);

  if (!event) {
    throw new DiscoveryDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  if (!eligibility.eligible) {
    throw new DiscoveryDomainError(403, "NOT_ELIGIBLE", eligibility.reason);
  }

  await enforceFeedbackSafetyGuards(eventId, session.user.id, {
    rating: parsedInput.rating,
    reviewText: parsedInput.reviewText,
  });

  const existingFeedback = await prisma.feedback.findUnique({
    where: {
      eventId_userId: {
        eventId,
        userId: session.user.id,
      },
    },
    select: {
      id: true,
      rating: true,
      reviewText: true,
      tags: true,
    },
  });

  const feedback = await prisma.feedback.upsert({
    where: {
      eventId_userId: {
        eventId,
        userId: session.user.id,
      },
    },
    update: {
      rating: parsedInput.rating,
      reviewText: parsedInput.reviewText,
      tags: parsedInput.tags,
    },
    create: {
      eventId,
      userId: session.user.id,
      rating: parsedInput.rating,
      reviewText: parsedInput.reviewText,
      tags: parsedInput.tags,
    },
  });

  const reputation = await getEventReputationSnapshot(eventId);

  await writeAuditEvent({
    actorId: session.user.id,
    action: existingFeedback ? "feedback.updated" : "feedback.submitted",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Feedback",
    targetId: feedback.id,
    oldValue: existingFeedback
      ? {
          rating: existingFeedback.rating,
          reviewText: existingFeedback.reviewText,
          tags: existingFeedback.tags,
        }
      : undefined,
    newValue: {
      rating: feedback.rating,
      reviewText: feedback.reviewText,
      tags: feedback.tags,
    },
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "reputation.event.recalculated",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Event",
    targetId: eventId,
    newValue: {
      eventReputationScore: reputation.eventReputationScore,
      organizerReputationScore: reputation.organizerReputationScore,
      ratingAverage: reputation.ratingAverage,
      ratingCount: reputation.ratingCount,
      attendanceRate: reputation.attendanceRate,
    },
  });

  return {
    feedback,
    reputation,
  };
}

export async function deleteMyEventFeedback(eventId: string) {
  const session = await getServerSessionOrNull();

  if (!session) {
    throw new DiscoveryDomainError(401, "UNAUTHORIZED", "Authentication is required.");
  }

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
    select: {
      id: true,
    },
  });

  if (!event) {
    throw new DiscoveryDomainError(404, "EVENT_NOT_FOUND", "Event not found.");
  }

  const existingFeedback = await prisma.feedback.findUnique({
    where: {
      eventId_userId: {
        eventId,
        userId: session.user.id,
      },
    },
    select: {
      id: true,
      rating: true,
      reviewText: true,
      tags: true,
    },
  });

  if (!existingFeedback) {
    throw new DiscoveryDomainError(404, "FEEDBACK_NOT_FOUND", "Feedback not found.");
  }

  await prisma.feedback.delete({
    where: {
      eventId_userId: {
        eventId,
        userId: session.user.id,
      },
    },
  });

  const reputation = await getEventReputationSnapshot(eventId);

  await writeAuditEvent({
    actorId: session.user.id,
    action: "feedback.deleted",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Feedback",
    targetId: existingFeedback.id,
    oldValue: {
      rating: existingFeedback.rating,
      reviewText: existingFeedback.reviewText,
      tags: existingFeedback.tags,
    },
  });

  await writeAuditEvent({
    actorId: session.user.id,
    action: "reputation.event.recalculated",
    scopeType: ScopeType.EVENT,
    scopeId: eventId,
    targetType: "Event",
    targetId: eventId,
    newValue: {
      eventReputationScore: reputation.eventReputationScore,
      organizerReputationScore: reputation.organizerReputationScore,
      ratingAverage: reputation.ratingAverage,
      ratingCount: reputation.ratingCount,
      attendanceRate: reputation.attendanceRate,
    },
  });

  return {
    deletedFeedbackId: existingFeedback.id,
    reputation,
  };
}

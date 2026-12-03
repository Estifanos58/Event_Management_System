"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import { Star, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/components/ui/utils";
import type { DiscoveryEventFeedbackState } from "@/domains/discovery/types";

type EventFeedbackPanelProps = {
  eventId: string;
  initialState: DiscoveryEventFeedbackState;
};

type ApiResponse<T> = {
  result?: T;
};

type FeedbackSubmitPayload = {
  rating: number;
  reviewText: string;
};

type ApiErrorShape = {
  error?: string;
  message?: string;
};

const FEEDBACK_QUERY_KEY = "event-feedback";

function parseError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== "object") {
    return fallback;
  }

  const casted = payload as ApiErrorShape;
  return casted.error ?? casted.message ?? fallback;
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function renderStars(value: number) {
  return Array.from({ length: 5 }, (_, index) => {
    const starValue = index + 1;
    const filled = starValue <= value;

    return (
      <Star
        key={`star:${starValue}`}
        className={cn(
          "h-4 w-4",
          filled ? "fill-[#E24A22] text-[#E24A22]" : "text-[#D4D4CE]",
        )}
      />
    );
  });
}

async function getEventFeedbackState(eventId: string, page: number, pageSize: number) {
  const response = await fetch(
    `/api/discovery/events/${eventId}/feedback?page=${page}&pageSize=${pageSize}`,
    {
      method: "GET",
      cache: "no-store",
    },
  );

  const payload = (await response.json().catch(() => null)) as unknown;

  if (!response.ok) {
    throw new Error(parseError(payload, "Failed to load attendee feedback."));
  }

  const result = (payload as ApiResponse<DiscoveryEventFeedbackState>)?.result;

  if (!result) {
    throw new Error("Feedback response is invalid.");
  }

  return result;
}

async function postEventFeedback(eventId: string, input: FeedbackSubmitPayload) {
  const response = await fetch(`/api/discovery/events/${eventId}/feedback`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });

  const payload = (await response.json().catch(() => null)) as unknown;

  if (!response.ok) {
    throw new Error(parseError(payload, "Failed to save feedback."));
  }
}

async function deleteEventFeedback(eventId: string) {
  const response = await fetch(`/api/discovery/events/${eventId}/feedback`, {
    method: "DELETE",
  });

  const payload = (await response.json().catch(() => null)) as unknown;

  if (!response.ok) {
    throw new Error(parseError(payload, "Failed to delete feedback."));
  }
}

export function EventFeedbackPanel({ eventId, initialState }: EventFeedbackPanelProps) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const [page, setPage] = useState(initialState.entryPagination.page);
  const [pageSize] = useState(initialState.entryPagination.pageSize);

  const [rating, setRating] = useState(initialState.viewerFeedback?.rating ?? 0);
  const [reviewText, setReviewText] = useState(initialState.viewerFeedback?.reviewText ?? "");

  const feedbackQuery = useQuery({
    queryKey: [FEEDBACK_QUERY_KEY, eventId, page, pageSize],
    queryFn: () => getEventFeedbackState(eventId, page, pageSize),
    initialData: page === initialState.entryPagination.page ? initialState : undefined,
    placeholderData: (previousData) => previousData,
  });

  const feedbackState = feedbackQuery.data ?? initialState;
  const viewerFeedback = feedbackState.viewerFeedback;
  const canSubmitFeedback = feedbackState.feedbackEligibility.eligible;

  function syncDraftFromState(nextState: DiscoveryEventFeedbackState) {
    setRating(nextState.viewerFeedback?.rating ?? 0);
    setReviewText(nextState.viewerFeedback?.reviewText ?? "");
  }

  const submitMutation = useMutation({
    mutationFn: async (payload: FeedbackSubmitPayload) => postEventFeedback(eventId, payload),
    onSuccess: async () => {
      toast.success("Feedback saved.");

      const refreshed = await feedbackQuery.refetch();
      if (refreshed.data) {
        setPage(refreshed.data.entryPagination.page);
        syncDraftFromState(refreshed.data);
      }

      router.refresh();
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to save feedback.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => deleteEventFeedback(eventId),
    onSuccess: async () => {
      toast.success("Your feedback was removed.");

      const refreshed = await feedbackQuery.refetch();
      if (refreshed.data) {
        setPage(refreshed.data.entryPagination.page);
        syncDraftFromState(refreshed.data);
      }

      router.refresh();
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to delete feedback.");
    },
  });

  const isPending = submitMutation.isPending || deleteMutation.isPending;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canSubmitFeedback) {
      toast.error(feedbackState.feedbackEligibility.reason);
      return;
    }

    const trimmedReviewText = reviewText.trim();

    if (rating < 1 || rating > 5) {
      toast.error("Select a star rating before submitting.");
      return;
    }

    if (trimmedReviewText.length < 2) {
      toast.error("Please write a comment before submitting.");
      return;
    }

    submitMutation.mutate({
      rating,
      reviewText: trimmedReviewText,
    });
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4DE] pb-4">
        <div>
          <p className="font-mono text-xs text-[#E24A22]">Reviews</p>
          <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0B0D11]">
            Attendee feedback
          </h2>
          <p className="mt-1.5 text-sm text-[#575B66] tabular-nums">
            {feedbackState.feedbackSummary.ratingCount === 0
              ? "No reviews have been submitted for this event yet."
              : `${feedbackState.feedbackSummary.ratingCount} ratings · ${feedbackState.feedbackSummary.ratingAverage.toFixed(1)} average`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-0.5">
            {renderStars(Math.round(feedbackState.feedbackSummary.ratingAverage))}
          </div>
          <span className="font-mono text-sm font-bold text-[#0B0D11] tabular-nums">
            {feedbackState.feedbackSummary.ratingAverage.toFixed(1)} / 5
          </span>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-bold text-[#0B0D11]">Share your review</h3>
          <p className="text-xs text-[#575B66]">{feedbackState.feedbackEligibility.reason}</p>
        </div>

        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          <div>
            <p className="text-xs font-semibold text-[#0B0D11]">Star rating</p>
            <div className="mt-2 flex items-center gap-1">
              {Array.from({ length: 5 }, (_, index) => {
                const starValue = index + 1;
                const filled = starValue <= rating;

                return (
                  <motion.button
                    key={`selector:${starValue}`}
                    type="button"
                    whileHover={prefersReducedMotion || !canSubmitFeedback ? undefined : { scale: 1.15 }}
                    whileTap={prefersReducedMotion || !canSubmitFeedback ? undefined : { scale: 0.94 }}
                    className="rounded-md p-1.5 transition-colors hover:bg-[#F1F1EE] disabled:opacity-50"
                    onClick={() => setRating(starValue)}
                    disabled={!canSubmitFeedback || isPending}
                    aria-label={`Rate ${starValue} stars`}
                  >
                    <Star
                      className={cn(
                        "h-5 w-5 transition-colors",
                        filled ? "fill-[#E24A22] text-[#E24A22]" : "text-[#D4D4CE]",
                      )}
                    />
                  </motion.button>
                );
              })}
            </div>
          </div>

          <label className="block text-xs font-semibold text-[#0B0D11]">
            Comment
            <Textarea
              className="mt-1.5 border-[#E4E4DE] bg-[#F8F8F6] text-sm text-[#0B0D11] placeholder:text-[#575B66]/70 focus:border-[#0B0D11] focus:bg-white"
              rows={4}
              value={reviewText}
              onChange={(event) => setReviewText(event.target.value)}
              placeholder="Share your experience with this event."
              disabled={!canSubmitFeedback || isPending}
            />
          </label>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="submit"
              disabled={!canSubmitFeedback || isPending}
              className="h-10 rounded-lg bg-[#0B0D11] px-4 text-sm font-semibold text-white hover:bg-[#E24A22]"
            >
              {submitMutation.isPending
                ? "Saving..."
                : viewerFeedback
                  ? "Update feedback"
                  : "Submit feedback"}
            </Button>

            {viewerFeedback ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => deleteMutation.mutate()}
                disabled={isPending}
                className="h-10 rounded-lg border-[#E4E4DE] bg-white text-sm font-medium text-[#0B0D11] hover:border-[#0B0D11]"
              >
                <Trash2 className="h-4 w-4" />
                {deleteMutation.isPending ? "Deleting..." : "Delete my feedback"}
              </Button>
            ) : null}
          </div>
        </form>
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#575B66]">
          <p className="font-mono tabular-nums">
            Page {feedbackState.entryPagination.page} of {feedbackState.entryPagination.totalPages} ·{" "}
            {feedbackState.entryPagination.total} comments
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="h-8 rounded-lg border-[#E4E4DE] bg-white text-xs text-[#0B0D11] hover:border-[#0B0D11]"
              disabled={feedbackState.entryPagination.page <= 1 || feedbackQuery.isFetching}
              onClick={() => setPage((previous) => Math.max(1, previous - 1))}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="h-8 rounded-lg border-[#E4E4DE] bg-white text-xs text-[#0B0D11] hover:border-[#0B0D11]"
              disabled={
                feedbackState.entryPagination.page >= feedbackState.entryPagination.totalPages ||
                feedbackQuery.isFetching
              }
              onClick={() =>
                setPage((previous) =>
                  Math.min(feedbackState.entryPagination.totalPages, previous + 1),
                )
              }
            >
              Next
            </Button>
          </div>
        </div>

        {feedbackQuery.isLoading ? (
          <div className="space-y-3" aria-busy="true">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={`feedback-skeleton-${idx}`}
                className="rounded-2xl border border-[#E4E4DE] bg-white p-5"
              >
                <div className="flex items-center justify-between">
                  <div className="space-y-2">
                    <div className="skeleton-shimmer h-4 w-32 rounded" />
                    <div className="skeleton-shimmer h-3 w-24 rounded" />
                  </div>
                  <div className="skeleton-shimmer h-4 w-24 rounded" />
                </div>
                <div className="mt-4 space-y-2">
                  <div className="skeleton-shimmer h-3.5 w-full rounded" />
                  <div className="skeleton-shimmer h-3.5 w-4/5 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : feedbackState.entries.length === 0 ? (
          <div className="rounded-2xl border border-[#E4E4DE] bg-white px-6 py-10 text-center">
            <p className="text-sm text-[#575B66]">No comments yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#E4E4DE] rounded-2xl border border-[#E4E4DE] bg-white">
            {feedbackState.entries.map((entry) => (
              <article key={entry.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-sm font-bold text-[#0B0D11]">{entry.userName}</p>
                    <p className="mt-0.5 font-mono text-xs text-[#575B66] tabular-nums">
                      {formatDateTime(entry.createdAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-0.5">{renderStars(entry.rating)}</div>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-[#575B66]">
                  {entry.reviewText?.trim() ? entry.reviewText : "No written comment provided."}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

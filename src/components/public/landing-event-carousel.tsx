"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Sparkles, Star } from "lucide-react";
import { EventCoverImage } from "@/components/public/event-cover-image";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import type { DiscoveryEventCard } from "@/domains/discovery/types";

type CarouselTab = "upcoming" | "newest";

function formatPrice(amount: number | null, currency: string | null) {
  if (amount === null) return "Pass info pending";
  if (amount <= 0) return "Free entry";

  try {
    return `From ${new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency ?? "USD",
      maximumFractionDigits: 0,
    }).format(amount)}`;
  } catch {
    return `From ${amount.toFixed(0)} ${currency ?? ""}`.trim();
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

function getVisibleCardsCount(width: number): number {
  if (width >= 1024) return 3;
  if (width >= 640) return 2;
  return 1;
}

export function LandingEventCarousel({
  upcomingEvents,
  newlyCreatedEvents,
}: {
  upcomingEvents: DiscoveryEventCard[];
  newlyCreatedEvents: DiscoveryEventCard[];
}) {
  const prefersReducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<CarouselTab>(
    upcomingEvents.length > 0 ? "upcoming" : "newest",
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [visibleCount, setVisibleCount] = useState(3);
  const [translateX, setTranslateX] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const activeEvents =
    activeTab === "upcoming"
      ? upcomingEvents.length > 0
        ? upcomingEvents
        : newlyCreatedEvents
      : newlyCreatedEvents.length > 0
        ? newlyCreatedEvents
        : upcomingEvents;

  const maxIndex = Math.max(0, activeEvents.length - visibleCount);
  const clampedIndex = Math.min(activeIndex, maxIndex);
  const slideCount = maxIndex + 1;

  const syncMeasurements = useCallback(
    (targetIndex: number) => {
      const viewport = viewportRef.current;
      const track = trackRef.current;
      if (!viewport || !track) return;

      const nextVisible = getVisibleCardsCount(window.innerWidth);
      setVisibleCount((prev) => (prev !== nextVisible ? nextVisible : prev));

      const nextMaxIndex = Math.max(0, activeEvents.length - nextVisible);
      const safeIndex = Math.min(Math.max(0, targetIndex), nextMaxIndex);
      if (safeIndex !== targetIndex) {
        setActiveIndex(safeIndex);
      }

      const child = track.children.item(safeIndex) as HTMLElement | null;
      const maxOffset = Math.max(0, track.scrollWidth - viewport.clientWidth);
      const rawOffset = child ? child.offsetLeft : 0;
      setTranslateX(-Math.min(rawOffset, maxOffset));
    },
    [activeEvents.length],
  );

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      syncMeasurements(clampedIndex);
    });

    const handleResize = () => syncMeasurements(clampedIndex);
    window.addEventListener("resize", handleResize);

    const resizeObserver =
      typeof ResizeObserver !== "undefined" && viewportRef.current
        ? new ResizeObserver(() => syncMeasurements(clampedIndex))
        : null;
    if (resizeObserver && viewportRef.current) {
      resizeObserver.observe(viewportRef.current);
    }

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", handleResize);
      resizeObserver?.disconnect();
    };
  }, [clampedIndex, activeTab, syncMeasurements]);

  useEffect(() => {
    if (prefersReducedMotion || isPaused || maxIndex <= 0) {
      return;
    }

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
    }, 5500);

    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, isPaused, maxIndex, activeTab]);

  if (upcomingEvents.length === 0 && newlyCreatedEvents.length === 0) {
    return null;
  }

  function handleTabChange(nextTab: CarouselTab) {
    setActiveTab(nextTab);
    setActiveIndex(0);
    setTranslateX(0);
  }

  function goToIndex(nextIndex: number) {
    const bounded = Math.min(Math.max(0, nextIndex), maxIndex);
    setActiveIndex(bounded);
    syncMeasurements(bounded);
  }

  function goPrev() {
    if (clampedIndex > 0) {
      goToIndex(clampedIndex - 1);
    }
  }

  function goNext() {
    if (clampedIndex < maxIndex) {
      goToIndex(clampedIndex + 1);
    }
  }

  const tabs: Array<{ id: CarouselTab; label: string; count: number }> = [
    { id: "upcoming", label: "Upcoming", count: upcomingEvents.length },
    { id: "newest", label: "Newly added", count: newlyCreatedEvents.length },
  ];

  return (
    <div
      className="space-y-6"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
    >
      <div className="flex flex-col justify-between gap-5 border-b border-[#E4E4DE] pb-5 lg:flex-row lg:items-end">
        <div>
          <p className="font-mono text-xs font-medium tracking-wider text-[#E24A22]">
            Fresh &amp; Scheduled
          </p>
          <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0B0D11] sm:text-4xl">
            Now open for registration
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#575B66]">
            Browse newly published programs and upcoming gatherings ordered in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          <div
            role="tablist"
            aria-label="Carousel event sorting"
            className="inline-flex items-center gap-1 rounded-xl border border-[#E4E4DE] bg-white p-1"
          >
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleTabChange(tab.id)}
                  className={`relative inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
                    isSelected ? "text-white" : "text-[#575B66] hover:text-[#0B0D11]"
                  }`}
                >
                  {isSelected ? (
                    <motion.span
                      layoutId="landing-carousel-tab"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-[#0B0D11]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10">{tab.label}</span>
                  <span
                    className={`relative z-10 font-mono text-[11px] tabular-nums ${
                      isSelected ? "text-[#FF8F66]" : "text-[#575B66]/70"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <span className="mr-1 hidden font-mono text-xs text-[#575B66] tabular-nums sm:inline">
              {String(clampedIndex + 1).padStart(2, "0")} /{" "}
              {String(slideCount).padStart(2, "0")}
            </span>
            <button
              type="button"
              onClick={goPrev}
              disabled={clampedIndex <= 0}
              aria-label="Previous events"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E4E4DE] bg-white text-[#0B0D11] transition-colors duration-150 hover:border-[#0B0D11] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              disabled={clampedIndex >= maxIndex}
              aria-label="Next events"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E4E4DE] bg-white text-[#0B0D11] transition-colors duration-150 hover:border-[#0B0D11] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={viewportRef}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") {
            event.preventDefault();
            goNext();
          } else if (event.key === "ArrowLeft") {
            event.preventDefault();
            goPrev();
          }
        }}
        onTouchStart={(event) => {
          touchStartXRef.current = event.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(event) => {
          const startX = touchStartXRef.current;
          const endX = event.changedTouches[0]?.clientX ?? null;
          touchStartXRef.current = null;
          if (startX === null || endX === null) return;
          const delta = endX - startX;
          if (delta < -42) {
            goNext();
          } else if (delta > 42) {
            goPrev();
          }
        }}
        aria-roledescription="carousel"
        aria-label={`${activeTab === "upcoming" ? "Upcoming" : "Newly added"} events carousel`}
        className="overflow-hidden pb-4 pt-2 focus-visible:outline-none"
      >
        <motion.div
          ref={trackRef}
          animate={{ x: translateX }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 280, damping: 32, mass: 0.9 }
          }
          className="flex gap-5 will-change-transform"
        >
          {activeEvents.map((event, idx) => {
            const schedule = formatDateTimeInTimezone(event.startAt, event.timezone);
            const priceLabel = formatPrice(event.minPrice, event.currency);
            const availabilityLabel = event.soldOut
              ? "Sold out"
              : event.remainingTickets === null
                ? "Open"
                : `${event.remainingTickets} left`;

            return (
              <article
                key={`${activeTab}-${event.id}`}
                className="group flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-[#E4E4DE] bg-white transition-all duration-200 hover:-translate-y-1 hover:border-[#0B0D11]/30 hover:shadow-md sm:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-2.5rem)/3)]"
              >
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
                    className="pointer-events-none absolute inset-0 bg-linear-to-t from-[#0B0D11]/80 via-[#0B0D11]/15 to-transparent"
                  />

                  <div className="absolute left-4 right-4 top-3.5 flex items-center justify-between text-[11px] font-mono text-white/85">
                    <span className="tabular-nums">
                      {String(idx + 1).padStart(2, "0")}.
                    </span>
                    {activeTab === "newest" ? (
                      <span className="inline-flex items-center gap-1 font-sans text-[11px] font-medium text-[#FF8F66]">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        New listing
                      </span>
                    ) : null}
                  </div>

                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs font-medium text-white/95">
                    <span className="truncate capitalize">
                      {event.venueMode.toLowerCase()}
                    </span>
                    <span className="font-mono tabular-nums">{availabilityLabel}</span>
                  </div>
                </Link>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#575B66]">
                    <p className="truncate">
                      <span className="font-semibold text-[#E24A22]">
                        {event.category ?? "General"}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">{schedule}</span>
                    </p>
                    {event.ratingCount > 0 ? (
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-[#0B0D11] tabular-nums">
                        <Star
                          className="h-3.5 w-3.5 fill-[#E24A22] text-[#E24A22]"
                          aria-hidden="true"
                        />
                        {event.ratingAverage.toFixed(1)}
                      </span>
                    ) : null}
                  </div>

                  <h3 className="mt-2.5 line-clamp-2 font-display text-lg font-bold leading-snug tracking-tight text-[#0B0D11]">
                    <Link
                      href={`/discover/${event.id}`}
                      className="transition-colors duration-150 group-hover:text-[#E24A22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                    >
                      {event.title}
                    </Link>
                  </h3>

                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#575B66]">
                    {event.description ??
                      "View session timings, venue details, and tiered pass inventory."}
                  </p>

                  <div className="mt-auto pt-5">
                    <div className="flex items-center justify-between gap-3 border-t border-[#E4E4DE] pt-3.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs text-[#575B66]">
                          {formatVenueLine(event)}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-semibold text-[#0B0D11] tabular-nums">
                          {priceLabel}
                        </p>
                      </div>
                      <Link
                        href={`/discover/${event.id}`}
                        aria-label={`Open ${event.title}`}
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
              </article>
            );
          })}
        </motion.div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div className="flex items-center gap-1.5" role="group" aria-label="Carousel slides">
          {Array.from({ length: slideCount }).map((_, idx) => {
            const isCurrent = idx === clampedIndex;
            const slideEvent = activeEvents[idx];
            return (
              <button
                key={`slide-dot-${activeTab}-${idx}`}
                type="button"
                onClick={() => goToIndex(idx)}
                aria-label={`Go to slide ${idx + 1}${slideEvent ? `: ${slideEvent.title}` : ""}`}
                className={`h-2 cursor-pointer rounded-full transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
                  isCurrent
                    ? "w-7 bg-[#E24A22]"
                    : "w-2 bg-[#D6D6CE] hover:bg-[#575B66]"
                }`}
              />
            );
          })}
        </div>

        <Link
          href={activeTab === "upcoming" ? "/discover?sort=date" : "/discover"}
          className="group inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-[#0B0D11] transition-colors hover:text-[#E24A22]"
        >
          {activeTab === "upcoming" ? "Browse full upcoming calendar" : "Explore all listings"}
          <ArrowRight
            className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Expand,
  Share2,
  Star,
  Ticket,
  X,
} from "lucide-react";
import { EventCoverImage } from "@/components/public/event-cover-image";

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export type DetailHeroProps = {
  title: string;
  category?: string | null;
  venueMode: string;
  region: string;
  organizerName: string;
  formattedSchedule: string;
  availabilityLabel: string;
  ratingAverage: number;
  ratingCount: number;
  coverImageUrl?: string | null;
};

export function EventDetailHero({
  title,
  category,
  venueMode,
  region,
  organizerName,
  formattedSchedule,
  availabilityLabel,
  ratingAverage,
  ratingCount,
  coverImageUrl,
}: DetailHeroProps) {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLElement | null>(null);
  const [copied, setCopied] = useState(false);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });
  const imageY = useTransform(scrollYProgress, [0, 1], [0, 48]);
  const imageScale = useTransform(scrollYProgress, [0, 1], [1.02, 1.1]);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section
      ref={containerRef}
      className="relative flex min-h-[400px] flex-col justify-between overflow-hidden rounded-2xl border border-[#0B0D11]/12 bg-[#0B0D11] sm:min-h-[460px]"
    >
      <motion.div
        style={prefersReducedMotion ? undefined : { y: imageY, scale: imageScale }}
        className="absolute inset-0"
      >
        <EventCoverImage
          src={coverImageUrl}
          category={category}
          alt={title}
          className="h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-linear-to-t from-[#0B0D11]/95 via-[#0B0D11]/46 to-[#0B0D11]/25"
        />
      </motion.div>

      <svg
        aria-hidden="true"
        viewBox="0 0 640 360"
        fill="none"
        className="pointer-events-none absolute right-0 top-0 h-full w-full opacity-45"
      >
        <motion.circle
          cx="520"
          cy="104"
          r="84"
          stroke="#F8F8F6"
          strokeOpacity="0.22"
          strokeWidth="1"
          strokeDasharray="6 8"
          animate={prefersReducedMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 54, ease: "linear", repeat: Infinity }}
          style={{ originX: "520px", originY: "104px" }}
        />
        <motion.circle
          cx="520"
          cy="104"
          r="128"
          stroke="#E24A22"
          strokeOpacity="0.48"
          strokeWidth="1.2"
          strokeDasharray="14 22"
          animate={prefersReducedMotion ? undefined : { rotate: -360 }}
          transition={{ duration: 72, ease: "linear", repeat: Infinity }}
          style={{ originX: "520px", originY: "104px" }}
        />
        <circle cx="520" cy="104" r="3" fill="#E24A22" />
      </svg>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 p-6 sm:p-8">
        <Link
          href="/discover"
          className="group inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-white/20 bg-[#0B0D11]/55 px-3.5 text-xs font-semibold text-white backdrop-blur-md transition-colors duration-150 hover:border-white/40 hover:bg-[#0B0D11]/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
        >
          <ArrowLeft
            className="h-3.5 w-3.5 transition-transform duration-150 group-hover:-translate-x-0.5"
            aria-hidden="true"
          />
          Back to directory
        </Link>

        <div className="flex items-center gap-3">
          {ratingCount > 0 ? (
            <span className="hidden items-center gap-1.5 font-mono text-xs font-medium text-white/90 tabular-nums sm:inline-flex">
              <Star className="h-3.5 w-3.5 fill-[#E24A22] text-[#E24A22]" aria-hidden="true" />
              {ratingAverage.toFixed(1)} ({ratingCount})
            </span>
          ) : null}

          <span className="font-mono text-xs font-medium text-white/90 tabular-nums">
            {availabilityLabel}
          </span>

          <button
            type="button"
            onClick={handleCopyLink}
            aria-label="Copy event link"
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 bg-[#0B0D11]/55 px-3 text-xs font-semibold text-white backdrop-blur-md transition-colors duration-150 hover:border-white/40 hover:bg-[#0B0D11]/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#FF8F66]" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                Share
              </>
            )}
          </button>
        </div>
      </div>

      <motion.div
        initial={{ y: 14 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
        className="relative z-10 p-6 sm:p-8 lg:p-10"
      >
        <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#FF8F66]">
          {category ? <span>{category}</span> : null}
          {category ? <span aria-hidden="true" className="text-white/40">·</span> : null}
          <span className="capitalize text-white/85">{venueMode.toLowerCase()}</span>
          <span aria-hidden="true" className="text-white/40">·</span>
          <span className="text-white/85">{region}</span>
        </p>

        <h1 className="mt-3 max-w-4xl font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-[3rem] lg:leading-[1.06]">
          {title}
        </h1>

        <p className="mt-3.5 text-sm font-medium text-white/80 tabular-nums sm:text-base">
          Hosted by <span className="text-white">{organizerName}</span>
          <span aria-hidden="true"> · </span>
          {formattedSchedule}
        </p>
      </motion.div>
    </section>
  );
}

export type BookingTierItem = {
  id: string;
  name: string;
  type: string;
  priceLabel: string;
  capacity: number;
  remaining?: number;
  maxOrderQuantity?: number;
  salesStatus?: string;
  isAvailable?: boolean;
  unavailableReason?: string | null;
  salesWindowLabel: string;
};

export function EventBookingSidebar({
  eventId,
  availabilityLabel,
  totalCapacity,
  soldTickets,
  activeHolds,
  remainingTickets,
  tiers,
}: {
  eventId: string;
  availabilityLabel: string;
  totalCapacity: number | null;
  soldTickets: number;
  activeHolds: number;
  remainingTickets: number | null;
  tiers: BookingTierItem[];
}) {
  const prefersReducedMotion = useReducedMotion();
  const defaultTier = tiers.find((tier) => tier.isAvailable !== false) ?? tiers[0];
  const [selectedTierId, setSelectedTierId] = useState<string>(defaultTier?.id ?? "");
  const [quantity, setQuantity] = useState<number>(1);

  const claimedCount = soldTickets + activeHolds;
  const fillRatio =
    totalCapacity && totalCapacity > 0
      ? Math.min(1, Math.max(0, claimedCount / totalCapacity))
      : null;

  const selectedTier = tiers.find((tier) => tier.id === selectedTierId) ?? defaultTier;
  const maxQty = Math.max(1, Math.min(10, selectedTier?.maxOrderQuantity ?? 10));
  const clampedQuantity = Math.min(quantity, maxQty);
  const canReserveSelectedTier = selectedTier ? selectedTier.isAvailable !== false : false;
  const checkoutQuery = new URLSearchParams();
  if (selectedTier?.id) {
    checkoutQuery.set("ticketClassId", selectedTier.id);
    checkoutQuery.set("qty", String(clampedQuantity));
  }
  const checkoutHref = checkoutQuery.toString()
    ? `/attendee/checkout/${eventId}?${checkoutQuery.toString()}`
    : `/attendee/checkout/${eventId}`;

  return (
    <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#575B66]">Availability</p>
          <p className="mt-1 font-display text-lg font-bold tracking-tight text-[#0B0D11]">
            {availabilityLabel}
          </p>
        </div>
        {selectedTier ? (
          <div className="text-right">
            <p className="text-xs text-[#575B66]">Selected tier</p>
            <p className="mt-0.5 font-mono text-lg font-bold text-[#0B0D11] tabular-nums">
              {selectedTier.priceLabel}
            </p>
          </div>
        ) : null}
      </div>

      {fillRatio !== null ? (
        <div className="mt-4">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F1F1EE]">
            <motion.div
              initial={prefersReducedMotion ? { scaleX: fillRatio } : { scaleX: 0 }}
              animate={{ scaleX: fillRatio }}
              transition={{ duration: 0.7, delay: 0.15, ease: EASE_OUT_EXPO }}
              style={{ originX: 0 }}
              className="h-full w-full rounded-full bg-[#E24A22]"
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-xs text-[#575B66] tabular-nums">
            <span>{soldTickets} sold · {activeHolds} holds</span>
            <span className="font-mono font-medium text-[#0B0D11]">
              {remainingTickets !== null ? `${remainingTickets} remaining` : `${totalCapacity} cap`}
            </span>
          </div>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E4E4DE] pt-4 text-xs text-[#575B66] tabular-nums">
          <div>
            <p>Sold tickets</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#0B0D11]">{soldTickets}</p>
          </div>
          <div>
            <p>Active holds</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#0B0D11]">{activeHolds}</p>
          </div>
        </div>
      )}

      <div className="mt-6 border-t border-[#E4E4DE] pt-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-[#0B0D11]">Ticket tiers</h2>
          <span className="font-mono text-xs text-[#575B66] tabular-nums">
            {tiers.length} {tiers.length === 1 ? "option" : "options"}
          </span>
        </div>

        {tiers.length === 0 ? (
          <p className="mt-3 text-sm text-[#575B66]">No ticket classes available yet.</p>
        ) : (
          <div className="mt-3 divide-y divide-[#E4E4DE] rounded-xl border border-[#E4E4DE] bg-[#F8F8F6]/60">
            {tiers.map((tier) => {
              const isSelected = tier.id === (selectedTier?.id ?? selectedTierId);
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setSelectedTierId(tier.id)}
                  aria-pressed={isSelected}
                  className={`relative w-full p-3.5 text-left transition-colors duration-150 first:rounded-t-xl last:rounded-b-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
                    isSelected
                      ? "bg-white text-[#0B0D11]"
                      : "bg-transparent hover:bg-white/60"
                  }`}
                >
                  {isSelected ? (
                    <motion.span
                      layoutId="selected-tier-indicator"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-[#0B0D11]"
                      aria-hidden="true"
                    />
                  ) : null}

                  <div className="relative z-10 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-display text-sm font-bold text-[#0B0D11]">
                          {tier.name}
                        </p>
                        {tier.salesStatus && tier.salesStatus !== "AVAILABLE" ? (
                          <span className="rounded-full bg-[#0B0D11]/8 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#575B66]">
                            {tier.salesStatus === "SOLD_OUT"
                              ? "Sold out"
                              : tier.salesStatus === "NOT_STARTED"
                                ? "Upcoming"
                                : tier.salesStatus === "PAUSED"
                                  ? "Paused"
                                  : "Ended"}
                          </span>
                        ) : tier.remaining !== undefined ? (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 tabular-nums">
                            {tier.remaining} left
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-[#575B66] tabular-nums">
                        {tier.type} · Capacity {tier.capacity}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-bold text-[#0B0D11] tabular-nums">
                      {tier.priceLabel}
                    </span>
                  </div>

                  <AnimatePresence initial={false}>
                    {isSelected ? (
                      <motion.p
                        initial={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                        animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                        transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                        className="relative z-10 mt-2.5 border-t border-[#E4E4DE] pt-2 text-[11px] leading-relaxed text-[#575B66] tabular-nums"
                      >
                        Sales window: {tier.salesWindowLabel}
                      </motion.p>
                    ) : null}
                  </AnimatePresence>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {tiers.length > 0 ? (
        <div className="mt-4 flex items-center justify-between rounded-xl border border-[#E4E4DE] bg-[#F8F8F6]/70 px-3.5 py-2.5">
          <span className="text-xs font-medium text-[#575B66]">Quantity</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setQuantity((prev) => Math.max(1, prev - 1))}
              disabled={!canReserveSelectedTier || clampedQuantity <= 1}
              aria-label="Decrease ticket quantity"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E4E4DE] bg-white font-mono text-sm font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11]/30 disabled:cursor-not-allowed disabled:opacity-45"
            >
              -
            </button>
            <span
              data-testid="booking-quantity-value"
              className="w-7 text-center font-mono text-sm font-bold text-[#0B0D11] tabular-nums"
            >
              {clampedQuantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((prev) => Math.min(maxQty, prev + 1))}
              disabled={!canReserveSelectedTier || clampedQuantity >= maxQty}
              aria-label="Increase ticket quantity"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E4E4DE] bg-white font-mono text-sm font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11]/30 disabled:cursor-not-allowed disabled:opacity-45"
            >
              +
            </button>
          </div>
        </div>
      ) : null}

      <div className="mt-5">
        {canReserveSelectedTier ? (
          <>
            <Link
              href={checkoutHref}
              className="group inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#E24A22] px-5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C43A16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
            >
              <Ticket className="h-4 w-4" aria-hidden="true" />
              Reserve {clampedQuantity} {clampedQuantity === 1 ? "ticket" : "tickets"}
              <ArrowUpRight
                className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </Link>
            <p className="mt-2.5 text-center text-xs text-[#575B66]">
              Instant inventory lock during checkout
            </p>
          </>
        ) : (
          <div className="rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] px-4 py-3 text-center">
            <p className="text-xs font-semibold text-[#0B0D11]">
              {selectedTier?.unavailableReason ?? "Selected ticket tier is currently unavailable."}
            </p>
            <p className="mt-1 text-[11px] text-[#575B66]">
              Choose another available tier above to continue.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function EventGalleryShowcase({
  images,
  title,
  category,
}: {
  images: string[];
  title: string;
  category?: string | null;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    if (activeIndex === null) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActiveIndex(null);
      } else if (event.key === "ArrowRight") {
        setActiveIndex((prev) => (prev === null ? null : (prev + 1) % images.length));
      } else if (event.key === "ArrowLeft") {
        setActiveIndex((prev) =>
          prev === null ? null : (prev - 1 + images.length) % images.length,
        );
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeIndex, images.length]);

  if (images.length === 0) {
    return (
      <p className="text-sm text-[#575B66]">
        No additional gallery visuals have been published for this event.
      </p>
    );
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {images.map((imageUrl, index) => {
          const isLead = images.length >= 3 && index === 0;
          return (
            <motion.button
              key={`${imageUrl}:${index}`}
              type="button"
              whileHover={prefersReducedMotion ? undefined : { y: -3 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              onClick={() => setActiveIndex(index)}
              className={`group relative overflow-hidden rounded-xl border border-[#E4E4DE] bg-[#F1F1EE] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
                isLead ? "sm:col-span-2 aspect-21/10" : "aspect-16/10"
              }`}
            >
              <EventCoverImage
                src={imageUrl}
                category={category}
                alt={`${title} gallery image ${index + 1}`}
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[#0B0D11]/0 transition-colors duration-200 group-hover:bg-[#0B0D11]/20"
              />
              <span className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B0D11]/65 text-white opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100">
                <Expand className="h-4 w-4" aria-hidden="true" />
              </span>
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence>
        {activeIndex !== null ? (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`${title} gallery preview`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setActiveIndex(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D11]/88 p-4 backdrop-blur-md sm:p-8"
          >
            <motion.div
              initial={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 10 }}
              animate={prefersReducedMotion ? undefined : { opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
              onClick={(event) => event.stopPropagation()}
              className="relative flex w-full max-w-5xl flex-col gap-3"
            >
              <div className="flex items-center justify-between text-xs text-white/80">
                <span className="font-mono tabular-nums">
                  {String(activeIndex + 1).padStart(2, "0")} / {String(images.length).padStart(2, "0")}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveIndex(null)}
                  aria-label="Close gallery lightbox"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="relative aspect-16/10 w-full overflow-hidden rounded-2xl border border-white/15 bg-[#0B0D11]">
                <EventCoverImage
                  src={images[activeIndex]}
                  category={category}
                  alt={`${title} gallery preview ${activeIndex + 1}`}
                  className="h-full w-full object-contain"
                />
              </div>

              {images.length > 1 ? (
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveIndex((activeIndex - 1 + images.length) % images.length)
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIndex((activeIndex + 1) % images.length)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              ) : null}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

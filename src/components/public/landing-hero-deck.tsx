"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  MapPin,
  Pause,
  Play,
} from "lucide-react";
import heroEventBannerImg from "@/assets/images/hero_event_banner_1796297048480.jpg";
import { EventCoverImage } from "@/components/public/event-cover-image";

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
const AUTO_ADVANCE_MS = 6000;

export type HeroDeckItem = {
  id: string;
  title: string;
  category: string | null;
  region: string;
  venueLabel: string;
  schedule: string;
  priceLabel: string;
  availabilityLabel: string;
  coverImageUrl: string | null;
  href: string;
};

const PLATFORM_FALLBACK_DECK: HeroDeckItem[] = [
  {
    id: "platform-deck-venues",
    title: "Curated Summits, Music Stages & Cultural Salons",
    category: "Live Directory",
    region: "Addis Ababa & Regional Hubs",
    venueLabel: "Physical & hybrid convention halls",
    schedule: "Timezone-verified live schedules",
    priceLabel: "Instant reservations",
    availabilityLabel: "Open directory",
    coverImageUrl: "/images/hero-gathering.jpg",
    href: "/discover",
  },
  {
    id: "platform-deck-hybrid",
    title: "Engineering Forums & Multi-Track Broadcasts",
    category: "Hybrid & Virtual",
    region: "Global Access",
    venueLabel: "Synced rooms & session programs",
    schedule: "Real-time tier capacity holds",
    priceLabel: "Chapa · Telebirr · Cards",
    availabilityLabel: "Explore formats",
    coverImageUrl: "/images/tech-workshop.jpg",
    href: "/discover?eventType=HYBRID",
  },
  {
    id: "platform-deck-organizers",
    title: "Publish Ticketing, Gate Check-In & Analytics",
    category: "Organizer Suite",
    region: "Verified Hubs",
    venueLabel: "Signed QR passes & offline gate sync",
    schedule: "End-to-end organizer workspace",
    priceLabel: "Launch in minutes",
    availabilityLabel: "Start hosting",
    coverImageUrl: "/images/music-acoustic.jpg",
    href: "/register",
  },
];

export function HeroParallaxBackdrop({
  imageUrl,
  alt,
}: {
  imageUrl?: string | null;
  alt: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], [0, 56]);
  const scale = useTransform(scrollYProgress, [0, 1], [1.02, 1.11]);
  const glowY = useTransform(scrollYProgress, [0, 1], [0, -28]);

  const resolvedSrc = imageUrl || heroEventBannerImg.src;

  return (
    <div ref={containerRef} className="pointer-events-none absolute inset-0 overflow-hidden">
      <motion.div
        style={prefersReducedMotion ? undefined : { y, scale }}
        className="h-full w-full will-change-transform"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-35"
        />
      </motion.div>

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-r from-[#0B0D11] via-[#0B0D11]/90 to-[#0B0D11]/72"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-[#0B0D11] via-transparent to-[#0B0D11]/60"
      />

      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { y: glowY }}
        animate={
          prefersReducedMotion
            ? undefined
            : {
                opacity: [0.32, 0.48, 0.32],
                scale: [1, 1.06, 1],
              }
        }
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -right-24 -top-24 h-[440px] w-[440px] rounded-full bg-[radial-gradient(circle,rgba(226,74,34,0.28)_0%,rgba(226,74,34,0)_70%)] blur-2xl will-change-transform"
      />

      <svg
        aria-hidden="true"
        viewBox="0 0 1200 720"
        fill="none"
        className="absolute inset-0 h-full w-full opacity-25"
        preserveAspectRatio="xMidYMid slice"
      >
        <path d="M0 140H1200" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <path d="M0 520H1200" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
        <path d="M780 0V720" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <motion.circle
          cx="960"
          cy="180"
          r="150"
          stroke="rgba(255,143,102,0.22)"
          strokeWidth="1"
          strokeDasharray="6 10"
          animate={prefersReducedMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 72, repeat: Infinity, ease: "linear" }}
          style={{ originX: "960px", originY: "180px" }}
        />
      </svg>
    </div>
  );
}

export function LandingHeroCardDeck({ items }: { items: HeroDeckItem[] }) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const springX = useSpring(pointerX, { stiffness: 150, damping: 24 });
  const springY = useSpring(pointerY, { stiffness: 150, damping: 24 });

  const backCardX = useTransform(springX, [-0.5, 0.5], [14, -14]);
  const backCardY = useTransform(springY, [-0.5, 0.5], [10, -10]);
  const midCardX = useTransform(springX, [-0.5, 0.5], [8, -8]);
  const midCardY = useTransform(springY, [-0.5, 0.5], [5, -5]);

  const deckItems: HeroDeckItem[] =
    items.length > 0 ? items.slice(0, 4) : PLATFORM_FALLBACK_DECK;

  const safeIndex = activeIndex % deckItems.length;
  const activeItem = deckItems[safeIndex] ?? deckItems[0];
  const secondaryItem = deckItems[(safeIndex + 1) % deckItems.length];
  const tertiaryItem = deckItems[(safeIndex + 2) % deckItems.length];
  const isPlaying = !prefersReducedMotion && !hoverPaused && !userPaused && deckItems.length > 1;

  useEffect(() => {
    if (!isPlaying) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % deckItems.length);
    }, AUTO_ADVANCE_MS);

    return () => window.clearInterval(timer);
  }, [isPlaying, deckItems.length]);

  function handlePrev() {
    setActiveIndex((prev) => (prev - 1 + deckItems.length) % deckItems.length);
  }

  function handleNext() {
    setActiveIndex((prev) => (prev + 1) % deckItems.length);
  }

  return (
    <div
      className="relative flex flex-col justify-center"
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => {
        setHoverPaused(false);
        pointerX.set(0);
        pointerY.set(0);
      }}
      onFocusCapture={() => setHoverPaused(true)}
      onBlurCapture={() => setHoverPaused(false)}
      onMouseMove={(event) => {
        if (prefersReducedMotion) return;
        const rect = event.currentTarget.getBoundingClientRect();
        pointerX.set((event.clientX - rect.left) / rect.width - 0.5);
        pointerY.set((event.clientY - rect.top) / rect.height - 0.5);
      }}
    >
      <div className="relative mx-auto w-full max-w-[540px] lg:ml-auto lg:mr-0">
        {deckItems.length > 2 && tertiaryItem ? (
          <motion.div
            aria-hidden="true"
            style={prefersReducedMotion ? undefined : { x: backCardX, y: backCardY }}
            className="pointer-events-none absolute -right-4 -top-4 bottom-8 left-6 hidden overflow-hidden rounded-2xl border border-white/12 bg-[#1A202D] sm:block"
          >
            <EventCoverImage
              src={tertiaryItem.coverImageUrl}
              category={tertiaryItem.category}
              seedKey={tertiaryItem.id}
              alt=""
              className="h-full w-full object-cover opacity-20"
            />
            <div className="absolute inset-0 bg-[#141822]/75" />
          </motion.div>
        ) : null}

        {deckItems.length > 1 && secondaryItem ? (
          <motion.div
            aria-hidden="true"
            style={prefersReducedMotion ? undefined : { x: midCardX, y: midCardY }}
            className="pointer-events-none absolute -right-2 -top-2 bottom-4 left-3 hidden overflow-hidden rounded-2xl border border-white/18 bg-[#151A25] sm:block"
          >
            <EventCoverImage
              src={secondaryItem.coverImageUrl}
              category={secondaryItem.category}
              seedKey={secondaryItem.id}
              alt=""
              className="h-full w-full object-cover opacity-30"
            />
            <div className="absolute inset-0 bg-linear-to-b from-[#141822]/85 to-[#12161F]/95" />
            <div className="relative z-10 p-4 font-mono text-[11px] text-white/55 truncate">
              Up next · {secondaryItem.title}
            </div>
          </motion.div>
        ) : null}

        <motion.div
          initial={prefersReducedMotion ? undefined : { y: 20, opacity: 0.01 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.1, ease: EASE_OUT_EXPO }}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              event.preventDefault();
              handleNext();
            } else if (event.key === "ArrowLeft") {
              event.preventDefault();
              handlePrev();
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
            if (delta < -40) handleNext();
            else if (delta > 40) handlePrev();
          }}
          tabIndex={0}
          aria-roledescription="carousel"
          aria-label="Featured event showcase"
          className="relative overflow-hidden rounded-2xl border border-white/18 bg-[#12161F] shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
        >
          {isPlaying ? (
            <div aria-hidden="true" className="h-[2px] w-full bg-white/10">
              <motion.div
                key={`hero-progress-${activeItem.id}-${safeIndex}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: "linear" }}
                className="h-full origin-left bg-[#E24A22]"
              />
            </div>
          ) : (
            <div aria-hidden="true" className="h-[2px] w-full bg-white/10" />
          )}

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeItem.id}
              initial={prefersReducedMotion ? undefined : { opacity: 0.01, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, x: -18 }}
              transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
            >
              <Link
                href={activeItem.href}
                className="group relative block aspect-16/10 overflow-hidden bg-[#181C26]"
              >
                <EventCoverImage
                  src={activeItem.coverImageUrl}
                  category={activeItem.category}
                  seedKey={activeItem.id}
                  alt={activeItem.title}
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-linear-to-t from-[#0B0D11] via-[#0B0D11]/35 to-transparent"
                />
                <div className="absolute left-5 right-5 top-4 flex items-center justify-between text-xs font-mono text-white/95">
                  <span className="tabular-nums">
                    {String(safeIndex + 1).padStart(2, "0")} /{" "}
                    {String(deckItems.length).padStart(2, "0")}
                  </span>
                  <span className="tabular-nums text-[#FF8F66]">
                    {activeItem.availabilityLabel}
                  </span>
                </div>
                <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
                  <p className="font-mono text-xs font-medium text-white/95">
                    {activeItem.category ?? "Featured"} · {activeItem.region}
                  </p>
                  <span className="font-mono text-xs font-semibold text-white tabular-nums">
                    {activeItem.priceLabel}
                  </span>
                </div>
              </Link>

              <div className="space-y-5 p-6">
                <div>
                  <h2 className="line-clamp-2 font-display text-2xl font-bold leading-snug tracking-tight text-white">
                    <Link
                      href={activeItem.href}
                      className="transition-colors hover:text-[#FF8F66] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                    >
                      {activeItem.title}
                    </Link>
                  </h2>

                  <div className="mt-3.5 space-y-2 text-sm text-white/75">
                    <p className="flex items-center gap-2 font-mono text-xs tabular-nums">
                      <Calendar className="h-4 w-4 shrink-0 text-[#FF8F66]" aria-hidden="true" />
                      <span className="truncate">{activeItem.schedule}</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 shrink-0 text-[#FF8F66]" aria-hidden="true" />
                      <span className="truncate">{activeItem.venueLabel}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePrev}
                      aria-label="Previous featured showcase"
                      className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-white/18 bg-white/5 text-white transition-colors hover:border-white/40 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      aria-label="Next featured showcase"
                      className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-white/18 bg-white/5 text-white transition-colors hover:border-white/40 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                    >
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserPaused((prev) => !prev)}
                      aria-pressed={userPaused}
                      aria-label={userPaused ? "Resume hero showcase auto-advance" : "Pause hero showcase auto-advance"}
                      className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-white/18 bg-white/5 text-white transition-colors hover:border-white/40 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                    >
                      {userPaused ? (
                        <Play className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Pause className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <Link
                    href={activeItem.href}
                    className="group inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#F8F8F6] px-5 text-sm font-semibold text-[#0B0D11] transition-colors hover:bg-[#E24A22] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                  >
                    {items.length > 0 ? "View event" : "Explore now"}
                    <ArrowUpRight
                      className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.div>

        {deckItems.length > 1 ? (
          <div className="mt-4 flex items-center justify-between gap-4 px-1">
            <div className="flex items-center gap-1.5" role="group" aria-label="Hero deck slides">
              {deckItems.map((item, idx) => {
                const isSelected = idx === safeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`Select showcase ${idx + 1}: ${item.title}`}
                    className={`h-2 cursor-pointer rounded-full transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
                      isSelected ? "w-8 bg-[#E24A22]" : "w-2 bg-white/30 hover:bg-white/60"
                    }`}
                  />
                );
              })}
            </div>
            <p className="font-mono text-xs text-white/55 tabular-nums">
              {userPaused ? "Paused" : "Auto-rotating"}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

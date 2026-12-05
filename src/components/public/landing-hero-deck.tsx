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

const SLIDE_VARIANTS = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 34 : -34,
    scale: 0.98,
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -34 : 34,
    scale: 0.98,
  }),
};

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
  const y = useTransform(scrollYProgress, [0, 1], [0, 68]);
  const scale = useTransform(scrollYProgress, [0, 1], [1.02, 1.12]);
  const glowY = useTransform(scrollYProgress, [0, 1], [0, -34]);
  const secondaryGlowY = useTransform(scrollYProgress, [0, 1], [0, 38]);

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
          className="h-full w-full object-cover opacity-38"
        />
      </motion.div>

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-r from-[#0B0D11] via-[#0B0D11]/88 to-[#0B0D11]/68"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-[#0B0D11] via-transparent to-[#0B0D11]/62"
      />

      {/* Ambient warm architectural glow fields (compositor-only) */}
      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { y: glowY }}
        animate={
          prefersReducedMotion
            ? undefined
            : {
                opacity: [0.3, 0.5, 0.3],
                scale: [1, 1.08, 1],
              }
        }
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -right-24 -top-24 h-[480px] w-[480px] rounded-full bg-[radial-gradient(circle,rgba(226,74,34,0.32)_0%,rgba(226,74,34,0)_70%)] blur-3xl will-change-transform"
      />
      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { y: secondaryGlowY }}
        animate={
          prefersReducedMotion
            ? undefined
            : {
                opacity: [0.14, 0.26, 0.14],
                scale: [1, 1.06, 1],
              }
        }
        transition={{ duration: 13, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -left-32 bottom-10 h-[380px] w-[380px] rounded-full bg-[radial-gradient(circle,rgba(255,143,102,0.22)_0%,rgba(255,143,102,0)_72%)] blur-3xl will-change-transform"
      />

      {/* Architectural grid lines & slow orbital ring */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 820"
        fill="none"
        className="absolute inset-0 h-full w-full opacity-30"
        preserveAspectRatio="xMidYMid slice"
      >
        <path d="M0 148H1440" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <path d="M0 610H1440" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
        <path d="M840 0V820" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <motion.circle
          cx="1140"
          cy="210"
          r="172"
          stroke="rgba(255,143,102,0.28)"
          strokeWidth="1"
          strokeDasharray="6 10"
          animate={prefersReducedMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 76, repeat: Infinity, ease: "linear" }}
          style={{ originX: "1140px", originY: "210px" }}
        />
        <motion.circle
          cx="1140"
          cy="210"
          r="242"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="1"
          strokeDasharray="12 18"
          animate={prefersReducedMotion ? undefined : { rotate: -360 }}
          transition={{ duration: 96, repeat: Infinity, ease: "linear" }}
          style={{ originX: "1140px", originY: "210px" }}
        />
      </svg>
    </div>
  );
}

export function LandingHeroCardDeck({ items }: { items: HeroDeckItem[] }) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);

  const deckWrapperRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const { scrollYProgress } = useScroll({
    target: deckWrapperRef,
    offset: ["start end", "end start"],
  });
  const scrollFloatY = useTransform(scrollYProgress, [0, 1], [14, -22]);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const springX = useSpring(pointerX, { stiffness: 140, damping: 24 });
  const springY = useSpring(pointerY, { stiffness: 140, damping: 24 });

  const backCardX = useTransform(springX, [-0.5, 0.5], [18, -18]);
  const backCardY = useTransform(springY, [-0.5, 0.5], [12, -12]);
  const midCardX = useTransform(springX, [-0.5, 0.5], [10, -10]);
  const midCardY = useTransform(springY, [-0.5, 0.5], [7, -7]);

  const deckItems: HeroDeckItem[] =
    items.length > 0 ? items.slice(0, 4) : PLATFORM_FALLBACK_DECK;

  const safeIndex = activeIndex % deckItems.length;
  const activeItem = deckItems[safeIndex] ?? deckItems[0];
  const secondaryItem = deckItems[(safeIndex + 1) % deckItems.length];
  const tertiaryItem = deckItems[(safeIndex + 2) % deckItems.length];
  const isPlaying =
    !prefersReducedMotion && !hoverPaused && !userPaused && deckItems.length > 1;

  useEffect(() => {
    if (!isPlaying) return;

    const timer = window.setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % deckItems.length);
    }, AUTO_ADVANCE_MS);

    return () => window.clearInterval(timer);
  }, [isPlaying, deckItems.length]);

  function handlePrev() {
    setDirection(-1);
    setActiveIndex((prev) => (prev - 1 + deckItems.length) % deckItems.length);
  }

  function handleNext() {
    setDirection(1);
    setActiveIndex((prev) => (prev + 1) % deckItems.length);
  }

  function handleSelect(idx: number) {
    setDirection(idx >= safeIndex ? 1 : -1);
    setActiveIndex(idx);
  }

  return (
    <motion.div
      ref={deckWrapperRef}
      style={prefersReducedMotion ? undefined : { y: scrollFloatY }}
      className="relative flex flex-col justify-center will-change-transform"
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
      <div className="relative mx-auto w-full max-w-[560px] lg:ml-auto lg:mr-0">
        {/* Depth Layer 2: Tertiary fanned card */}
        {deckItems.length > 2 && tertiaryItem ? (
          <motion.div
            aria-hidden="true"
            style={prefersReducedMotion ? undefined : { x: backCardX, y: backCardY }}
            className="pointer-events-none absolute -right-5 -top-5 bottom-10 left-8 hidden overflow-hidden rounded-2xl border border-white/12 bg-[#1A202E] shadow-xl sm:block"
          >
            <EventCoverImage
              src={tertiaryItem.coverImageUrl}
              category={tertiaryItem.category}
              seedKey={tertiaryItem.id}
              alt=""
              className="h-full w-full object-cover opacity-22"
            />
            <div className="absolute inset-0 bg-[#121620]/75" />
          </motion.div>
        ) : null}

        {/* Depth Layer 1: Secondary peeking card (clickable to advance) */}
        {deckItems.length > 1 && secondaryItem ? (
          <motion.button
            type="button"
            onClick={handleNext}
            aria-label={`Jump to next showcase: ${secondaryItem.title}`}
            style={prefersReducedMotion ? undefined : { x: midCardX, y: midCardY }}
            className="group/peek absolute -right-2.5 -top-2.5 bottom-5 left-4 hidden cursor-pointer overflow-hidden rounded-2xl border border-white/18 bg-[#151A26] text-left shadow-xl transition-colors hover:border-[#FF8F66]/45 sm:block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
          >
            <EventCoverImage
              src={secondaryItem.coverImageUrl}
              category={secondaryItem.category}
              seedKey={secondaryItem.id}
              alt=""
              className="h-full w-full object-cover opacity-32 transition-opacity group-hover/peek:opacity-45"
            />
            <div className="absolute inset-0 bg-linear-to-b from-[#131722]/88 to-[#12161F]/96" />
            <div className="relative z-10 flex items-center justify-between gap-2 px-4 py-3 font-mono text-[11px] text-white/65">
              <span className="truncate">Up next · {secondaryItem.title}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#FF8F66]" aria-hidden="true" />
            </div>
          </motion.button>
        ) : null}

        {/* Active Foreground Card */}
        <motion.div
          initial={prefersReducedMotion ? undefined : { y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.65, delay: 0.14, ease: EASE_OUT_EXPO }}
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
          className="relative overflow-hidden rounded-2xl border border-white/20 bg-[#12161F] shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
        >
          <div aria-hidden="true" className="h-[3px] w-full bg-white/10">
            {isPlaying ? (
              <motion.div
                key={`hero-progress-${activeItem.id}-${safeIndex}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: "linear" }}
                className="h-full origin-left bg-[#E24A22]"
              />
            ) : (
              <div className="h-full w-full bg-white/15" />
            )}
          </div>

          <AnimatePresence mode="wait" initial={false} custom={direction}>
            <motion.div
              key={activeItem.id}
              custom={direction}
              variants={prefersReducedMotion ? undefined : SLIDE_VARIANTS}
              initial={prefersReducedMotion ? undefined : "enter"}
              animate="center"
              exit={prefersReducedMotion ? undefined : "exit"}
              transition={{ duration: 0.34, ease: EASE_OUT_EXPO }}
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
                <div className="absolute left-6 right-6 top-4 flex items-center justify-between text-xs font-mono text-white/95">
                  <span className="tabular-nums">
                    {String(safeIndex + 1).padStart(2, "0")} /{" "}
                    {String(deckItems.length).padStart(2, "0")}
                  </span>
                  <span className="tabular-nums font-semibold text-[#FF8F66]">
                    {activeItem.availabilityLabel}
                  </span>
                </div>
                <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between gap-3">
                  <p className="font-mono text-xs font-medium text-white/95">
                    {activeItem.category ?? "Featured"} · {activeItem.region}
                  </p>
                  <span className="font-mono text-sm font-bold text-white tabular-nums">
                    {activeItem.priceLabel}
                  </span>
                </div>
              </Link>

              <div className="space-y-5 p-6 sm:p-7">
                <div>
                  <h2 className="line-clamp-2 font-display text-2xl font-bold leading-snug tracking-tight text-white">
                    <Link
                      href={activeItem.href}
                      className="transition-colors hover:text-[#FF8F66] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                    >
                      {activeItem.title}
                    </Link>
                  </h2>

                  <div className="mt-4 space-y-2 text-sm text-white/75">
                    <p className="flex items-center gap-2.5 font-mono text-xs tabular-nums">
                      <Calendar className="h-4 w-4 shrink-0 text-[#FF8F66]" aria-hidden="true" />
                      <span className="truncate">{activeItem.schedule}</span>
                    </p>
                    <p className="flex items-center gap-2.5">
                      <MapPin className="h-4 w-4 shrink-0 text-[#FF8F66]" aria-hidden="true" />
                      <span className="truncate">{activeItem.venueLabel}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/12 pt-5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePrev}
                      aria-label="Previous featured showcase"
                      className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-white/18 bg-white/5 text-white transition-colors hover:border-white/45 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      aria-label="Next featured showcase"
                      className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-white/18 bg-white/5 text-white transition-colors hover:border-white/45 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                    >
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserPaused((prev) => !prev)}
                      aria-pressed={userPaused}
                      aria-label={
                        userPaused
                          ? "Resume hero showcase auto-advance"
                          : "Pause hero showcase auto-advance"
                      }
                      className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-white/18 bg-white/5 text-white transition-colors hover:border-white/45 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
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
            <div className="flex items-center gap-2" role="group" aria-label="Hero deck slides">
              {deckItems.map((item, idx) => {
                const isSelected = idx === safeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(idx)}
                    aria-label={`Select showcase ${idx + 1}: ${item.title}`}
                    className={`h-2 cursor-pointer rounded-full transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
                      isSelected ? "w-9 bg-[#E24A22]" : "w-2.5 bg-white/30 hover:bg-white/65"
                    }`}
                  />
                );
              })}
            </div>
            <p className="font-mono text-xs text-white/60 tabular-nums">
              {userPaused ? "Paused" : hoverPaused ? "Hover paused" : "Auto-rotating"}
            </p>
          </div>
        ) : null}
      </div>
    </motion.div>
  );
}

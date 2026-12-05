"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Calendar, MapPin } from "lucide-react";
import heroEventBannerImg from "@/assets/images/hero_event_banner_1796297048480.jpg";
import { EventCoverImage } from "@/components/public/event-cover-image";

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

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
  const y = useTransform(scrollYProgress, [0, 1], [0, 48]);
  const scale = useTransform(scrollYProgress, [0, 1], [1.02, 1.1]);

  const resolvedSrc = imageUrl || heroEventBannerImg.src;

  return (
    <div ref={containerRef} className="pointer-events-none absolute inset-0 overflow-hidden">
      <motion.div
        style={prefersReducedMotion ? undefined : { y, scale }}
        className="h-full w-full"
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
        className="absolute inset-0 bg-linear-to-r from-[#0B0D11] via-[#0B0D11]/88 to-[#0B0D11]/72"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-[#0B0D11] via-transparent to-[#0B0D11]/55"
      />
    </div>
  );
}

export function LandingHeroCardDeck({ items }: { items: HeroDeckItem[] }) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);

  const deckItems: HeroDeckItem[] =
    items.length > 0
      ? items.slice(0, 4)
      : [
          {
            id: "fallback-showcase",
            title: "Addis Tech, Music & Design Season",
            category: "Featured",
            region: "Addis Ababa",
            venueLabel: "Regional & Virtual Hubs",
            schedule: "Updated continuously",
            priceLabel: "Open registration",
            availabilityLabel: "Live catalog",
            coverImageUrl: "/images/hero-gathering.jpg",
            href: "/discover",
          },
        ];

  const safeIndex = activeIndex % deckItems.length;
  const activeItem = deckItems[safeIndex] ?? deckItems[0];
  const secondaryItem = deckItems[(safeIndex + 1) % deckItems.length];
  const tertiaryItem = deckItems[(safeIndex + 2) % deckItems.length];

  function handlePrev() {
    setActiveIndex((prev) => (prev - 1 + deckItems.length) % deckItems.length);
  }

  function handleNext() {
    setActiveIndex((prev) => (prev + 1) % deckItems.length);
  }

  return (
    <div className="relative flex flex-col justify-center">
      <div className="relative mx-auto w-full max-w-lg lg:ml-auto lg:mr-0">
        {deckItems.length > 2 ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -top-3 bottom-7 left-5 hidden rounded-2xl border border-white/10 bg-[#1B202C]/70 sm:block"
          >
            {tertiaryItem ? (
              <div className="p-4 text-[11px] font-mono text-white/35 truncate">
                {tertiaryItem.title}
              </div>
            ) : null}
          </div>
        ) : null}

        {deckItems.length > 1 ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-1.5 -top-1.5 bottom-3.5 left-2.5 hidden rounded-2xl border border-white/15 bg-[#151923]/85 sm:block"
          >
            {secondaryItem ? (
              <div className="p-4 text-[11px] font-mono text-white/45 truncate">
                Next · {secondaryItem.title}
              </div>
            ) : null}
          </div>
        ) : null}

        <motion.div
          initial={prefersReducedMotion ? undefined : { y: 16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
          className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#12161F] shadow-2xl"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeItem.id}
              initial={prefersReducedMotion ? undefined : { opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, x: -14 }}
              transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            >
              <Link
                href={activeItem.href}
                className="group relative block aspect-16/10 overflow-hidden bg-[#181C26]"
              >
                <EventCoverImage
                  src={activeItem.coverImageUrl ?? "/images/hero-gathering.jpg"}
                  category={activeItem.category}
                  alt={activeItem.title}
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-linear-to-t from-[#0B0D11] via-[#0B0D11]/30 to-transparent"
                />
                <div className="absolute left-5 right-5 top-4 flex items-center justify-between text-xs font-mono text-white/90">
                  <span>
                    {String(safeIndex + 1).padStart(2, "0")} /{" "}
                    {String(deckItems.length).padStart(2, "0")}
                  </span>
                  <span className="tabular-nums text-[#FF8F66]">
                    {activeItem.availabilityLabel}
                  </span>
                </div>
                <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
                  <p className="font-mono text-xs font-medium text-white/90">
                    {activeItem.category ?? "Featured"} · {activeItem.region}
                  </p>
                  <span className="font-mono text-xs font-semibold text-white tabular-nums">
                    {activeItem.priceLabel}
                  </span>
                </div>
              </Link>

              <div className="space-y-4 p-5 sm:p-6">
                <div>
                  <h2 className="line-clamp-2 font-display text-xl font-bold leading-snug tracking-tight text-white">
                    <Link
                      href={activeItem.href}
                      className="transition-colors hover:text-[#FF8F66] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                    >
                      {activeItem.title}
                    </Link>
                  </h2>

                  <div className="mt-3 space-y-1.5 text-xs text-white/75">
                    <p className="flex items-center gap-2 font-mono tabular-nums">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-[#FF8F66]" aria-hidden="true" />
                      <span className="truncate">{activeItem.schedule}</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#FF8F66]" aria-hidden="true" />
                      <span className="truncate">{activeItem.venueLabel}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                  {deckItems.length > 1 ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handlePrev}
                        aria-label="Previous featured event"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white transition-colors hover:border-white/35 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNext}
                        aria-label="Next featured event"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white transition-colors hover:border-white/35 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                      >
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-white/55">Verified listing</span>
                  )}

                  <Link
                    href={activeItem.href}
                    className="group inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#F8F8F6] px-4 text-xs font-semibold text-[#0B0D11] transition-colors hover:bg-[#E24A22] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                  >
                    View event
                    <ArrowUpRight
                      className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
}

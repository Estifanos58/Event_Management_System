"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  animate,
  AnimatePresence,
  motion,
  MotionConfig,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { ArrowRight, ArrowUpRight, CheckCircle2 } from "lucide-react";
import heroEventBannerImg from "@/assets/images/hero_event_banner_1796297048480.jpg";
import { EventCoverImage } from "@/components/public/event-cover-image";

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function PublicMotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function ScrollProgressLine() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[#E24A22]"
    />
  );
}

export function HeroTextReveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ y: 14 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.5, delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MotionReveal({
  children,
  className,
  delay = 0,
  yOffset = 16,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
}) {
  return (
    <motion.div
      initial={{ y: yOffset }}
      whileInView={{ y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: 0.48, delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MotionStaggerGrid({
  children,
  className,
  staggerDelay = 0.055,
}: {
  children: ReactNode;
  className?: string;
  staggerDelay?: number;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: "some" }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MotionStaggerItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { y: 16, scale: 0.99 },
        visible: {
          y: 0,
          scale: 1,
          transition: {
            duration: 0.44,
            ease: EASE_OUT_EXPO,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MotionCardLift({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.article
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 360, damping: 28 }}
      className={className}
    >
      {children}
    </motion.article>
  );
}

export function MotionMetricCounter({
  value,
  suffix = "",
}: {
  value: number;
  suffix?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: "some" });
  const [animatedValue, setAnimatedValue] = useState(value);

  useEffect(() => {
    if (prefersReducedMotion || !inView || value <= 0) {
      return;
    }

    const startValue = Math.max(0, Math.floor(value * 0.25));
    const controls = animate(startValue, value, {
      duration: 0.9,
      ease: EASE_OUT_EXPO,
      onUpdate: (latest) => {
        setAnimatedValue(Math.round(latest));
      },
    });

    return () => controls.stop();
  }, [value, inView, prefersReducedMotion]);

  const renderedValue = prefersReducedMotion || value <= 0 ? value : animatedValue;

  return (
    <span ref={ref} className="font-mono tabular-nums">
      {renderedValue.toLocaleString("en-US")}
      {suffix}
    </span>
  );
}

export type HeroSpotlightItem = {
  id: string;
  title: string;
  category: string | null;
  region: string;
  venueLabel: string;
  schedule: string;
  priceLabel: string;
  coverImageUrl: string | null;
  href: string;
};

export function HeroKineticStage({
  liveCount,
  regionCount,
  featuredTitle,
  featuredRegion,
  featuredSchedule,
  featuredHref,
  featuredItems = [],
}: {
  liveCount: number;
  regionCount: number;
  featuredTitle: string;
  featuredRegion: string;
  featuredSchedule: string;
  featuredHref: string;
  featuredItems?: HeroSpotlightItem[];
}) {
  const prefersReducedMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start start", "end start"],
  });
  const scrollImageY = useTransform(scrollYProgress, [0, 1], [0, 32]);
  const scrollImageScale = useTransform(scrollYProgress, [0, 1], [1.04, 1.11]);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const springX = useSpring(pointerX, { stiffness: 130, damping: 24 });
  const springY = useSpring(pointerY, { stiffness: 130, damping: 24 });

  const imageX = useTransform(springX, [-0.5, 0.5], [-10, 10]);
  const imageY = useTransform(springY, [-0.5, 0.5], [-8, 8]);
  const vectorX = useTransform(springX, [-0.5, 0.5], [16, -16]);
  const vectorY = useTransform(springY, [-0.5, 0.5], [12, -12]);

  const spotlights: HeroSpotlightItem[] =
    featuredItems.length > 0
      ? featuredItems.slice(0, 3).map((item, idx) => ({
          ...item,
          coverImageUrl: idx === 0 ? heroEventBannerImg.src : item.coverImageUrl ?? heroEventBannerImg.src,
        }))
      : [
          {
            id: "default-spotlight",
            title: featuredTitle,
            category: "Featured",
            region: featuredRegion,
            venueLabel: featuredRegion,
            schedule: featuredSchedule,
            priceLabel: "Open registration",
            coverImageUrl: heroEventBannerImg.src,
            href: featuredHref,
          },
        ];

  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const safeIndex = Math.min(spotlightIndex, spotlights.length - 1);
  const activeSpotlight = spotlights[safeIndex] ?? spotlights[0];
  const stageImageSrc = activeSpotlight.coverImageUrl ?? heroEventBannerImg.src;

  return (
    <motion.div
      ref={stageRef}
      initial={{ y: 14, scale: 0.99 }}
      animate={{ y: 0, scale: 1 }}
      transition={{ duration: 0.58, delay: 0.06, ease: EASE_OUT_EXPO }}
      onMouseMove={(event) => {
        if (prefersReducedMotion) return;
        const rect = event.currentTarget.getBoundingClientRect();
        pointerX.set((event.clientX - rect.left) / rect.width - 0.5);
        pointerY.set((event.clientY - rect.top) / rect.height - 0.5);
      }}
      onMouseLeave={() => {
        pointerX.set(0);
        pointerY.set(0);
      }}
      className="group relative flex h-full min-h-[430px] flex-col justify-between overflow-hidden rounded-2xl border border-[#0B0D11]/14 bg-[#0B0D11] shadow-md lg:min-h-[480px]"
    >
      <motion.div
        style={{ x: imageX, y: scrollImageY, scale: scrollImageScale }}
        className="absolute inset-0"
      >
        <motion.div style={{ y: imageY }} className="h-full w-full">
          <EventCoverImage
            key={stageImageSrc}
            src={stageImageSrc}
            category={activeSpotlight.category}
            alt={activeSpotlight.title}
            className="h-full w-full object-cover transition-transform duration-700 ease-out"
          />
        </motion.div>
        <div className="absolute inset-0 bg-linear-to-t from-[#0B0D11] via-[#0B0D11]/55 to-[#0B0D11]/25" />
      </motion.div>

      <motion.svg
        aria-hidden="true"
        viewBox="0 0 640 460"
        fill="none"
        style={{ x: vectorX, y: vectorY }}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-60"
      >
        <motion.circle
          cx="504"
          cy="112"
          r="88"
          stroke="#F8F8F6"
          strokeOpacity="0.26"
          strokeWidth="1"
          strokeDasharray="6 8"
          animate={prefersReducedMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 48, ease: "linear", repeat: Infinity }}
          style={{ originX: "504px", originY: "112px" }}
        />
        <motion.circle
          cx="504"
          cy="112"
          r="134"
          stroke="#E24A22"
          strokeOpacity="0.56"
          strokeWidth="1.25"
          strokeDasharray="14 22"
          animate={prefersReducedMotion ? undefined : { rotate: -360 }}
          transition={{ duration: 64, ease: "linear", repeat: Infinity }}
          style={{ originX: "504px", originY: "112px" }}
        />
        <line
          x1="44"
          y1="72"
          x2="260"
          y2="72"
          stroke="#F8F8F6"
          strokeOpacity="0.28"
          strokeWidth="1"
        />
        <circle cx="504" cy="112" r="3" fill="#E24A22" />
      </motion.svg>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 p-6 text-xs font-medium text-[#F8F8F6]/90">
        <div>
          <span className="font-mono text-[11px] tracking-wider text-white/80">
            Featured Program
          </span>
          <span className="ml-3 font-mono tabular-nums text-white/65">
            {liveCount} live · {regionCount} hubs
          </span>
        </div>

        {spotlights.length > 1 ? (
          <div
            role="tablist"
            aria-label="Hero spotlight selector"
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0B0D11]/65 p-1 backdrop-blur-sm"
          >
            {spotlights.map((item, idx) => {
              const selected = idx === safeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`Spotlight ${idx + 1}: ${item.title}`}
                  onClick={() => setSpotlightIndex(idx)}
                  className={`relative h-7 rounded-md px-2.5 font-mono text-[11px] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
                    selected ? "text-[#0B0D11]" : "text-white/75 hover:text-white"
                  }`}
                >
                  {selected ? (
                    <motion.span
                      layoutId="hero-stage-tab"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-md bg-white"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10 font-semibold">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="relative z-10 border-t border-white/15 bg-[#0B0D11]/82 p-6 backdrop-blur-md">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeSpotlight.id}
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: 8 }}
            animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="font-mono text-[11px] tracking-wider text-[#FF8F66]">
                {activeSpotlight.category ?? "Event"} · {activeSpotlight.region}
              </p>
              <span className="font-mono text-xs font-semibold text-white/90 tabular-nums">
                {activeSpotlight.priceLabel}
              </span>
            </div>

            <div className="mt-2.5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <h2 className="line-clamp-2 font-display text-xl font-bold leading-snug text-white">
                  {activeSpotlight.title}
                </h2>
                <p className="mt-1.5 text-xs text-white/75 tabular-nums">
                  {activeSpotlight.schedule} · {activeSpotlight.venueLabel}
                </p>
              </div>
              <Link
                href={activeSpotlight.href}
                className="group/btn inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#F8F8F6] px-4 text-xs font-semibold text-[#0B0D11] transition-colors duration-150 hover:bg-[#E24A22] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
              >
                Inspect event
                <ArrowUpRight
                  className="h-3.5 w-3.5 transition-transform duration-150 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

export type CategoryRailItem = {
  label: string;
  value: string;
  href: string;
  active: boolean;
};

export function CategoryMotionRail({
  items,
  layoutIdPrefix = "cat-rail",
}: {
  items: CategoryRailItem[];
  layoutIdPrefix?: string;
}) {
  return (
    <nav
      aria-label="Event categories"
      className="flex items-center gap-1 overflow-x-auto border-b border-[#E4E4DE] pb-2"
    >
      {items.map((item) => (
        <Link
          key={item.value}
          href={item.href}
          className={`relative shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
            item.active ? "text-[#F8F8F6]" : "text-[#575B66] hover:text-[#0B0D11]"
          }`}
        >
          {item.active ? (
            <motion.span
              layoutId={layoutIdPrefix}
              transition={{ type: "spring", stiffness: 400, damping: 32 }}
              className="absolute inset-0 rounded-lg bg-[#0B0D11]"
              aria-hidden="true"
            />
          ) : null}
          <span className="relative z-10">{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

const OPERATIONS_PHASES = [
  {
    id: "holds",
    number: "01",
    title: "Tiered Ticketing & Seat Holds",
    kicker: "Inventory & Waitlist",
    summary:
      "Configure early-bird, VIP, and general tiers with atomic 10-minute checkout locks and automated waitlist promotion when capacity frees.",
    highlights: [
      "Per-ticket-class capacity & release windows",
      "Atomic concurrency locks prevent overselling",
    ],
    metrics: [
      { label: "Hold window", value: "10 min TTL" },
      { label: "Concurrency", value: "Atomic locks" },
      { label: "Waitlist", value: "Auto-notified" },
    ],
  },
  {
    id: "payments",
    number: "02",
    title: "Chapa, Telebirr, CBE Birr & SantimPay",
    kicker: "Payment Reliability",
    summary:
      "Accept regional and international payments through idempotent checkout flows, HMAC-SHA256 webhook verification, and guarded refund limits.",
    highlights: [
      "Chapa, Telebirr, CBE Birr & SantimPay adapters",
      "Replay protection with transient failure recovery",
    ],
    metrics: [
      { label: "Providers", value: "4 gateways" },
      { label: "Webhooks", value: "HMAC-SHA256" },
      { label: "Deduplication", value: "Idempotent keys" },
    ],
  },
  {
    id: "gates",
    number: "03",
    title: "Signed QR & Offline Gate Check-In",
    kicker: "Venue Access Control",
    summary:
      "Cryptographically signed QR passes validate per-gate tier permissions instantly and sync queued offline burst scans when connectivity returns.",
    highlights: [
      "Gate-level ticket class access matrix",
      "Deterministic timestamp duplicate rejection",
    ],
    metrics: [
      { label: "Verification", value: "Signed QR tokens" },
      { label: "Offline mode", value: "Queue replay sync" },
      { label: "Duplicates", value: "Instant rejection" },
    ],
  },
  {
    id: "settlements",
    number: "04",
    title: "Real-Time Analytics & Settlement Ledger",
    kicker: "Financial Governance",
    summary:
      "Track live sales velocity, gate check-in throughput, platform fees, refunds, and payouts inside an append-only organization ledger.",
    highlights: [
      "Live attendance & ticket tier conversion rates",
      "Immutable per-event audit and payout trail",
    ],
    metrics: [
      { label: "Telemetry", value: "Live gate metrics" },
      { label: "Accounting", value: "Per-event ledger" },
      { label: "Compliance", value: "Append-only audit" },
    ],
  },
] as const;

function OperationsDiagram({ phaseId }: { phaseId: (typeof OPERATIONS_PHASES)[number]["id"] }) {
  const prefersReducedMotion = useReducedMotion();

  if (phaseId === "holds") {
    return (
      <svg viewBox="0 0 460 176" fill="none" className="h-44 w-full" aria-hidden="true">
        <rect x="20" y="38" width="116" height="98" rx="12" stroke="rgba(255,255,255,0.18)" fill="rgba(255,255,255,0.02)" />
        <motion.rect
          x="172"
          y="24"
          width="116"
          height="126"
          rx="12"
          stroke="#E24A22"
          strokeWidth="1.5"
          fill="rgba(226,74,34,0.12)"
          initial={prefersReducedMotion ? undefined : { scale: 0.96 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
        />
        <rect x="324" y="38" width="116" height="98" rx="12" stroke="rgba(255,255,255,0.18)" fill="rgba(255,255,255,0.02)" />

        <motion.path
          d="M136 87H172"
          stroke="#FF8F66"
          strokeWidth="1.75"
          strokeDasharray="4 4"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45 }}
        />
        <motion.path
          d="M288 87H324"
          stroke="#FF8F66"
          strokeWidth="1.75"
          strokeDasharray="4 4"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45, delay: 0.12 }}
        />
        <motion.circle
          cx="154"
          cy="87"
          r="3.5"
          fill="#FF8F66"
          animate={prefersReducedMotion ? undefined : { x: [-12, 12, -12] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
        />
        <text x="78" y="80" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontFamily="monospace">Select Tier</text>
        <text x="78" y="100" textAnchor="middle" fill="rgba(255,255,255,0.52)" fontSize="10" fontFamily="monospace">Capacity Check</text>
        <text x="230" y="76" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontFamily="monospace">Seat Lock</text>
        <text x="230" y="96" textAnchor="middle" fill="#FF8F66" fontSize="10" fontFamily="monospace">10:00 TTL</text>
        <text x="230" y="114" textAnchor="middle" fill="rgba(255,255,255,0.55)" fontSize="9" fontFamily="monospace">Active Hold</text>
        <text x="382" y="80" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontFamily="monospace">Confirm</text>
        <text x="382" y="100" textAnchor="middle" fill="rgba(255,255,255,0.52)" fontSize="10" fontFamily="monospace">Issue Pass</text>
      </svg>
    );
  }

  if (phaseId === "payments") {
    return (
      <svg viewBox="0 0 460 176" fill="none" className="h-44 w-full" aria-hidden="true">
        <rect x="20" y="34" width="128" height="108" rx="12" stroke="rgba(255,255,255,0.18)" fill="rgba(255,255,255,0.02)" />
        <rect x="182" y="34" width="128" height="108" rx="12" stroke="#E24A22" strokeWidth="1.5" fill="rgba(226,74,34,0.1)" />
        <rect x="344" y="34" width="96" height="108" rx="12" stroke="rgba(255,255,255,0.18)" fill="rgba(255,255,255,0.02)" />
        <path d="M148 88H182" stroke="#FF8F66" strokeWidth="1.75" />
        <path d="M310 88H344" stroke="#FF8F66" strokeWidth="1.75" />
        <motion.rect
          x="198"
          y="108"
          width="96"
          height="14"
          rx="4"
          fill="rgba(226,74,34,0.28)"
          initial={prefersReducedMotion ? undefined : { scaleX: 0.2 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
          style={{ originX: "198px" }}
        />
        <text x="84" y="76" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontFamily="monospace">Checkout Key</text>
        <text x="84" y="96" textAnchor="middle" fill="rgba(255,255,255,0.5)" fontSize="10" fontFamily="monospace">1 Active Attempt</text>
        <text x="246" y="70" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontFamily="monospace">HMAC Webhook</text>
        <text x="246" y="90" textAnchor="middle" fill="#FF8F66" fontSize="10" fontFamily="monospace">Verified Signature</text>
        <text x="246" y="118" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontFamily="monospace">Guarded Refund</text>
        <text x="392" y="82" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontFamily="monospace">Captured</text>
        <text x="392" y="101" textAnchor="middle" fill="rgba(255,255,255,0.5)" fontSize="10" fontFamily="monospace">Immutable</text>
      </svg>
    );
  }

  if (phaseId === "gates") {
    return (
      <svg viewBox="0 0 460 176" fill="none" className="h-44 w-full" aria-hidden="true">
        <motion.circle
          cx="114"
          cy="88"
          r="54"
          stroke="rgba(255,255,255,0.22)"
          strokeDasharray="5 5"
          animate={prefersReducedMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 30, ease: "linear", repeat: Infinity }}
          style={{ originX: "114px", originY: "88px" }}
        />
        <circle
          cx="114"
          cy="88"
          r="30"
          stroke="#E24A22"
          strokeWidth="1.5"
          fill="rgba(226,74,34,0.14)"
        />
        <motion.path
          d="M168 88H254"
          stroke="#FF8F66"
          strokeWidth="1.75"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
        />
        <rect x="254" y="34" width="182" height="108" rx="12" stroke="rgba(255,255,255,0.22)" fill="rgba(255,255,255,0.02)" />
        <line x1="278" y1="74" x2="408" y2="74" stroke="rgba(255,255,255,0.35)" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="278" y1="94" x2="384" y2="94" stroke="#E24A22" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="278" y1="114" x2="354" y2="114" stroke="rgba(255,255,255,0.25)" strokeWidth="2.5" strokeLinecap="round" />
        <text x="114" y="92" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontFamily="monospace">Signed QR</text>
        <text x="345" y="54" textAnchor="middle" fill="rgba(255,255,255,0.78)" fontSize="10" fontFamily="monospace">Gate &amp; Offline Sync</text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 460 176" fill="none" className="h-44 w-full" aria-hidden="true">
      <path
        d="M32 132L122 98L212 108L310 52L426 36V144H32V132Z"
        fill="rgba(226,74,34,0.14)"
      />
      <motion.path
        d="M32 132L122 98L212 108L310 52L426 36"
        stroke="#E24A22"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.75, ease: EASE_OUT_EXPO }}
      />
      <line x1="32" y1="144" x2="426" y2="144" stroke="rgba(255,255,255,0.2)" />
      <circle cx="122" cy="98" r="4" fill="#FFFFFF" />
      <circle cx="212" cy="108" r="4" fill="#FFFFFF" />
      <circle cx="310" cy="52" r="4" fill="#FFFFFF" />
      <circle cx="426" cy="36" r="5" fill="#E24A22" />
      <text x="32" y="28" fill="rgba(255,255,255,0.65)" fontSize="10" fontFamily="monospace">Gross Sales → Net Settlement</text>
    </svg>
  );
}

export function OperationsInteractiveShowcase() {
  const prefersReducedMotion = useReducedMotion();
  const [activeId, setActiveId] = useState<(typeof OPERATIONS_PHASES)[number]["id"]>("holds");
  const activePhase = OPERATIONS_PHASES.find((phase) => phase.id === activeId) ?? OPERATIONS_PHASES[0];

  return (
    <div className="grid gap-8 lg:grid-cols-[0.86fr_1.14fr] lg:items-stretch">
      <div
        className="flex flex-col divide-y divide-white/10 border-y border-white/10"
        role="tablist"
        aria-label="Operational workflow stages"
      >
        {OPERATIONS_PHASES.map((phase) => {
          const isActive = phase.id === activeId;
          return (
            <button
              key={phase.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveId(phase.id)}
              className={`group relative flex flex-1 items-start gap-4 px-5 py-5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
                isActive
                  ? "bg-white/[0.06] text-white"
                  : "text-white/65 hover:bg-white/[0.03] hover:text-white"
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="ops-active-indicator"
                  transition={{ type: "spring", stiffness: 360, damping: 30 }}
                  className="absolute inset-x-0 top-0 h-[2px] bg-[#E24A22]"
                  aria-hidden="true"
                />
              ) : null}
              <span
                className={`pt-0.5 font-mono text-xs tabular-nums ${
                  isActive ? "text-[#FF8F66]" : "text-white/40"
                }`}
              >
                {phase.number}.
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-base font-bold tracking-tight">
                    {phase.title}
                  </p>
                  <ArrowRight
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                      isActive
                        ? "translate-x-0 text-[#FF8F66]"
                        : "-translate-x-1 opacity-0 group-hover:translate-x-0 group-hover:opacity-60"
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-white/65">
                  {phase.summary}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#12151D] p-6 sm:p-8">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activePhase.id}
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: 10 }}
            animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            className="flex h-full flex-col justify-between gap-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
              <div>
                <p className="font-mono text-xs text-[#FF8F66] tabular-nums">
                  Stage {activePhase.number} · {activePhase.kicker}
                </p>
                <h3 className="mt-1 font-display text-xl font-bold text-white">
                  {activePhase.title}
                </h3>
              </div>
              <Link
                href="/register"
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-white/80 transition-colors hover:text-[#FF8F66]"
              >
                Open organizer tools
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0B0D11]/70 p-4 sm:p-5">
              <OperationsDiagram phaseId={activePhase.id} />
            </div>

            <div className="space-y-5">
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {activePhase.highlights.map((highlight) => (
                  <li
                    key={highlight}
                    className="flex items-start gap-2 text-xs leading-relaxed text-white/80"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E24A22]"
                      aria-hidden="true"
                    />
                    <span>{highlight}</span>
                  </li>
                ))}
              </ul>

              <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-5">
                {activePhase.metrics.map((metric) => (
                  <div key={metric.label}>
                    <p className="text-xs text-white/50">{metric.label}</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                      {metric.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

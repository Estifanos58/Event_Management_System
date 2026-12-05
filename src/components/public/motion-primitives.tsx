"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  animate,
  AnimatePresence,
  motion,
  MotionConfig,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
} from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  LineChart,
  Pause,
  Play,
  QrCode,
  Ticket,
} from "lucide-react";

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
const OPS_AUTO_CYCLE_MS = 6500;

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

export function HeroAccentRule({ delay = 0 }: { delay?: number }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.span
      aria-hidden="true"
      initial={prefersReducedMotion ? undefined : { scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: 0.65, delay, ease: EASE_OUT_EXPO }}
      className="inline-block h-[2px] w-10 origin-left bg-[#E24A22]"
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
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? undefined : { opacity: 0, y: 26 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.62, delay, ease: EASE_OUT_EXPO }}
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
  yOffset = 30,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? undefined : { opacity: 0, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: 0.6, delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MotionStaggerGrid({
  children,
  className,
  staggerDelay = 0.06,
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
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      variants={
        prefersReducedMotion
          ? undefined
          : {
              hidden: { opacity: 0, y: 26, scale: 0.975 },
              visible: {
                opacity: 1,
                y: 0,
                scale: 1,
                transition: {
                  duration: 0.54,
                  ease: EASE_OUT_EXPO,
                },
              },
            }
      }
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
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.article
      whileHover={prefersReducedMotion ? undefined : { y: -6 }}
      transition={{ type: "spring", stiffness: 320, damping: 24 }}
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
  const hasAnimatedRef = useRef(false);
  const [animatedValue, setAnimatedValue] = useState(value);

  useEffect(() => {
    if (prefersReducedMotion || !inView || value <= 0 || hasAnimatedRef.current) {
      return;
    }

    hasAnimatedRef.current = true;
    const controls = animate(0, value, {
      duration: 1.15,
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

export function CtaArchitecturalBackdrop() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <motion.div
        animate={
          prefersReducedMotion
            ? undefined
            : {
                opacity: [0.24, 0.42, 0.24],
                scale: [1, 1.07, 1],
              }
        }
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -right-28 -top-28 h-[380px] w-[380px] rounded-full bg-[radial-gradient(circle,rgba(226,74,34,0.34)_0%,rgba(226,74,34,0)_70%)] blur-2xl will-change-transform"
      />
      <svg
        viewBox="0 0 1100 360"
        fill="none"
        className="absolute inset-0 h-full w-full opacity-35"
        preserveAspectRatio="xMidYMid slice"
      >
        <motion.path
          d="M-20 310C220 270 360 110 640 120C840 128 960 40 1120 20"
          stroke="rgba(255,143,102,0.45)"
          strokeWidth="1.25"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 1.2, ease: EASE_OUT_EXPO }}
        />
        <motion.circle
          cx="940"
          cy="180"
          r="120"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1"
          strokeDasharray="6 8"
          animate={prefersReducedMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 64, repeat: Infinity, ease: "linear" }}
          style={{ originX: "940px", originY: "180px" }}
        />
      </svg>
    </div>
  );
}

export type PublicDesktopNavItem = {
  href: string;
  label: string;
  active: boolean;
};

export function PublicDesktopNav({ items }: { items: PublicDesktopNavItem[] }) {
  const prefersReducedMotion = useReducedMotion();
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);

  return (
    <nav
      aria-label="Primary navigation"
      onMouseLeave={() => setHoveredHref(null)}
      className="hidden items-center gap-7 md:flex"
    >
      {items.map((item) => {
        const showUnderline = hoveredHref ? hoveredHref === item.href : item.active;
        return (
          <Link
            key={item.href}
            href={item.href}
            onMouseEnter={() => setHoveredHref(item.href)}
            onFocus={() => setHoveredHref(item.href)}
            onBlur={() => setHoveredHref(null)}
            className={`relative shrink-0 whitespace-nowrap py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
              item.active || hoveredHref === item.href
                ? "text-[#0B0D11]"
                : "text-[#575B66] hover:text-[#0B0D11]"
            }`}
          >
            <span>{item.label}</span>
            {showUnderline ? (
              <motion.span
                layoutId="public-header-underline"
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 420, damping: 32 }
                }
                aria-hidden="true"
                className={`absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full ${
                  item.active ? "bg-[#E24A22]" : "bg-[#0B0D11]/60"
                }`}
              />
            ) : null}
          </Link>
        );
      })}
    </nav>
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
    shortTitle: "Tiered Ticketing",
    shortDetail: "Early-bird waves, VIP allotments, and 10-minute atomic seat holds.",
    title: "Tiered Ticketing & Seat Holds",
    kicker: "Inventory & Waitlist",
    icon: Ticket,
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
    shortTitle: "Ethiopian & Card Payments",
    shortDetail: "Chapa, Telebirr, CBE Birr, and SantimPay with verified webhooks.",
    title: "Chapa, Telebirr, CBE Birr & SantimPay",
    kicker: "Payment Reliability",
    icon: CreditCard,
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
    shortTitle: "Signed QR Check-In",
    shortDetail: "Gate-scoped QR validation with offline scan queuing and sync.",
    title: "Signed QR & Offline Gate Check-In",
    kicker: "Venue Access Control",
    icon: QrCode,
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
    shortTitle: "Live Analytics & Payouts",
    shortDetail: "Real-time gate throughput, conversion tracking, and settlement ledgers.",
    title: "Real-Time Analytics & Settlement Ledger",
    kicker: "Financial Governance",
    icon: LineChart,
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
      <svg viewBox="0 0 460 196" fill="none" className="h-52 w-full sm:h-56" aria-hidden="true">
        <rect x="20" y="44" width="116" height="108" rx="14" stroke="rgba(255,255,255,0.2)" fill="rgba(255,255,255,0.03)" />
        <motion.rect
          x="172"
          y="26"
          width="116"
          height="144"
          rx="14"
          stroke="#E24A22"
          strokeWidth="1.75"
          fill="rgba(226,74,34,0.14)"
          initial={prefersReducedMotion ? undefined : { scale: 0.94, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
        />
        <rect x="324" y="44" width="116" height="108" rx="14" stroke="rgba(255,255,255,0.2)" fill="rgba(255,255,255,0.03)" />

        <motion.path
          d="M136 98H172"
          stroke="#FF8F66"
          strokeWidth="2"
          strokeDasharray="4 4"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.48 }}
        />
        <motion.path
          d="M288 98H324"
          stroke="#FF8F66"
          strokeWidth="2"
          strokeDasharray="4 4"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.48, delay: 0.14 }}
        />
        <motion.circle
          cx="154"
          cy="98"
          r="4"
          fill="#FF8F66"
          animate={prefersReducedMotion ? undefined : { x: [-12, 12, -12] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
        />
        <text x="78" y="90" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontFamily="monospace">Select Tier</text>
        <text x="78" y="110" textAnchor="middle" fill="rgba(255,255,255,0.58)" fontSize="10" fontFamily="monospace">Capacity Check</text>
        <text x="230" y="84" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontFamily="monospace">Seat Lock</text>
        <text x="230" y="106" textAnchor="middle" fill="#FF8F66" fontSize="11" fontFamily="monospace">10:00 TTL</text>
        <text x="230" y="128" textAnchor="middle" fill="rgba(255,255,255,0.62)" fontSize="10" fontFamily="monospace">Active Hold</text>
        <text x="382" y="90" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontFamily="monospace">Confirm</text>
        <text x="382" y="110" textAnchor="middle" fill="rgba(255,255,255,0.58)" fontSize="10" fontFamily="monospace">Issue Pass</text>
      </svg>
    );
  }

  if (phaseId === "payments") {
    return (
      <svg viewBox="0 0 460 196" fill="none" className="h-52 w-full sm:h-56" aria-hidden="true">
        <rect x="20" y="38" width="128" height="120" rx="14" stroke="rgba(255,255,255,0.2)" fill="rgba(255,255,255,0.03)" />
        <rect x="182" y="38" width="128" height="120" rx="14" stroke="#E24A22" strokeWidth="1.75" fill="rgba(226,74,34,0.12)" />
        <rect x="344" y="38" width="96" height="120" rx="14" stroke="rgba(255,255,255,0.2)" fill="rgba(255,255,255,0.03)" />
        <motion.path
          d="M148 98H182"
          stroke="#FF8F66"
          strokeWidth="2"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.4 }}
        />
        <motion.path
          d="M310 98H344"
          stroke="#FF8F66"
          strokeWidth="2"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.4, delay: 0.14 }}
        />
        <motion.rect
          x="198"
          y="118"
          width="96"
          height="18"
          rx="5"
          fill="rgba(226,74,34,0.34)"
          initial={prefersReducedMotion ? undefined : { scaleX: 0.18 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.56, ease: EASE_OUT_EXPO }}
          style={{ originX: "198px" }}
        />
        <text x="84" y="84" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontFamily="monospace">Checkout Key</text>
        <text x="84" y="106" textAnchor="middle" fill="rgba(255,255,255,0.58)" fontSize="10" fontFamily="monospace">1 Active Attempt</text>
        <text x="246" y="78" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontFamily="monospace">HMAC Webhook</text>
        <text x="246" y="99" textAnchor="middle" fill="#FF8F66" fontSize="10.5" fontFamily="monospace">Verified Signature</text>
        <text x="246" y="131" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace">Guarded Refund</text>
        <text x="392" y="92" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontFamily="monospace">Captured</text>
        <text x="392" y="112" textAnchor="middle" fill="rgba(255,255,255,0.58)" fontSize="10" fontFamily="monospace">Immutable</text>
      </svg>
    );
  }

  if (phaseId === "gates") {
    return (
      <svg viewBox="0 0 460 196" fill="none" className="h-52 w-full sm:h-56" aria-hidden="true">
        <motion.circle
          cx="114"
          cy="98"
          r="60"
          stroke="rgba(255,255,255,0.24)"
          strokeDasharray="5 5"
          animate={prefersReducedMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 28, ease: "linear", repeat: Infinity }}
          style={{ originX: "114px", originY: "98px" }}
        />
        <circle
          cx="114"
          cy="98"
          r="34"
          stroke="#E24A22"
          strokeWidth="1.75"
          fill="rgba(226,74,34,0.16)"
        />
        <motion.path
          d="M174 98H254"
          stroke="#FF8F66"
          strokeWidth="2"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
        />
        <rect x="254" y="38" width="182" height="120" rx="14" stroke="rgba(255,255,255,0.24)" fill="rgba(255,255,255,0.03)" />
        <motion.line
          x1="278"
          y1="82"
          x2="408"
          y2="82"
          stroke="rgba(255,255,255,0.42)"
          strokeWidth="3"
          strokeLinecap="round"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.4 }}
        />
        <motion.line
          x1="278"
          y1="104"
          x2="388"
          y2="104"
          stroke="#E24A22"
          strokeWidth="3"
          strokeLinecap="round"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45, delay: 0.1 }}
        />
        <motion.line
          x1="278"
          y1="126"
          x2="358"
          y2="126"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="3"
          strokeLinecap="round"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        />
        <text x="114" y="102" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontFamily="monospace">Signed QR</text>
        <text x="345" y="61" textAnchor="middle" fill="rgba(255,255,255,0.85)" fontSize="10.5" fontFamily="monospace">Gate &amp; Offline Sync</text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 460 196" fill="none" className="h-52 w-full sm:h-56" aria-hidden="true">
      <path
        d="M32 146L122 106L212 116L310 58L426 38V160H32V146Z"
        fill="rgba(226,74,34,0.18)"
      />
      <motion.path
        d="M32 146L122 106L212 116L310 58L426 38"
        stroke="#E24A22"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.8, ease: EASE_OUT_EXPO }}
      />
      <line x1="32" y1="160" x2="426" y2="160" stroke="rgba(255,255,255,0.24)" />
      <circle cx="122" cy="106" r="4.5" fill="#FFFFFF" />
      <circle cx="212" cy="116" r="4.5" fill="#FFFFFF" />
      <circle cx="310" cy="58" r="4.5" fill="#FFFFFF" />
      <circle cx="426" cy="38" r="6" fill="#E24A22" />
      <text x="32" y="30" fill="rgba(255,255,255,0.75)" fontSize="11" fontFamily="monospace">Gross Sales → Net Settlement</text>
    </svg>
  );
}

export function OperationsInteractiveShowcase() {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);

  const activePhase = OPERATIONS_PHASES[activeIndex] ?? OPERATIONS_PHASES[0];
  const isAutoCycling = !prefersReducedMotion && !hoverPaused && !userPaused;

  useEffect(() => {
    if (!isAutoCycling) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % OPERATIONS_PHASES.length);
    }, OPS_AUTO_CYCLE_MS);

    return () => window.clearInterval(timer);
  }, [isAutoCycling]);

  return (
    <div
      className="space-y-8"
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      onFocusCapture={() => setHoverPaused(true)}
      onBlurCapture={() => setHoverPaused(false)}
    >
      {/* Synchronized 4-pillar capability selector cards */}
      <div
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        role="tablist"
        aria-label="Organizer platform capabilities"
      >
        {OPERATIONS_PHASES.map((phase, idx) => {
          const Icon = phase.icon;
          const isActive = idx === activeIndex;
          return (
            <motion.button
              key={phase.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveIndex(idx)}
              whileHover={prefersReducedMotion ? undefined : { y: -4 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              className={`group relative flex h-full cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border p-6 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
                isActive
                  ? "border-[#E24A22]/70 bg-white/[0.09] text-white"
                  : "border-white/12 bg-white/[0.03] text-white/75 hover:border-white/28 hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="ops-pillar-top-bar"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  className="absolute inset-x-0 top-0 h-[2px] bg-[#E24A22]"
                  aria-hidden="true"
                />
              ) : null}

              <div className="flex w-full items-center justify-between">
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    isActive ? "text-[#FF8F66]" : "text-white/45"
                  }`}
                >
                  {phase.number}.
                </span>
                <span
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                    isActive
                      ? "border-[#E24A22]/50 bg-[#E24A22]/20 text-[#FF8F66]"
                      : "border-white/12 bg-white/[0.04] text-white/75 group-hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>

              <div className="mt-6">
                <h3 className="font-display text-lg font-bold tracking-tight text-white">
                  {phase.shortTitle}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-white/70">
                  {phase.shortDetail}
                </p>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Synchronized Live Architecture Stage */}
      <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#12161F]">
        <div aria-hidden="true" className="h-[2px] w-full bg-white/10">
          {isAutoCycling ? (
            <motion.div
              key={`ops-progress-${activePhase.id}`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: OPS_AUTO_CYCLE_MS / 1000, ease: "linear" }}
              className="h-full origin-left bg-[#E24A22]"
            />
          ) : (
            <div className="h-full w-full bg-white/10" />
          )}
        </div>

        <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:p-10">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`ops-copy-${activePhase.id}`}
              initial={prefersReducedMotion ? undefined : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
              className="flex flex-col justify-between gap-6"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-mono text-xs font-semibold tracking-wider text-[#FF8F66] tabular-nums">
                    Stage {activePhase.number} · {activePhase.kicker}
                  </p>
                  <button
                    type="button"
                    onClick={() => setUserPaused((prev) => !prev)}
                    aria-pressed={userPaused}
                    aria-label={userPaused ? "Resume stage auto-cycle" : "Pause stage auto-cycle"}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-medium text-white/80 transition-colors hover:border-white/35 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                  >
                    {userPaused ? (
                      <>
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Resume cycle</span>
                      </>
                    ) : (
                      <>
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Pause cycle</span>
                      </>
                    )}
                  </button>
                </div>

                <h3 className="mt-3 font-display text-2xl font-extrabold leading-snug tracking-tight text-white sm:text-3xl">
                  {activePhase.title}
                </h3>
                <p className="mt-3 text-base leading-relaxed text-white/75">
                  {activePhase.summary}
                </p>
              </div>

              <ul className="space-y-3 border-t border-white/10 pt-5">
                {activePhase.highlights.map((highlight) => (
                  <li
                    key={highlight}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-white/85"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#E24A22]"
                      aria-hidden="true"
                    />
                    <span>{highlight}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <Link
                  href="/register"
                  className="group/link inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-5 text-sm font-semibold text-[#0B0D11] transition-colors hover:bg-[#E24A22] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                >
                  Open organizer tools
                  <ArrowUpRight
                    className="h-4 w-4 transition-transform duration-150 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </Link>

                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => (prev + 1) % OPERATIONS_PHASES.length)}
                  className="group/next inline-flex min-h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-white/80 transition-colors hover:text-[#FF8F66]"
                >
                  <span>Next stage</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-150 group-hover/next:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </motion.div>
          </AnimatePresence>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`ops-diagram-${activePhase.id}`}
              initial={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
              className="flex flex-col gap-5"
            >
              <div className="rounded-xl border border-white/12 bg-[#0B0D11]/90 p-5 sm:p-6">
                <OperationsDiagram phaseId={activePhase.id} />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                {activePhase.metrics.map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3.5"
                  >
                    <p className="text-xs text-white/55">{metric.label}</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-white tabular-nums sm:text-base">
                      {metric.value}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

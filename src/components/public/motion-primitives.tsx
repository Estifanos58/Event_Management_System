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
import { ArrowRight, ArrowUpRight, CheckCircle2 } from "lucide-react";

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
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? undefined : { opacity: 0.01, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.56, delay, ease: EASE_OUT_EXPO }}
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
  yOffset = 20,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? undefined : { y: yOffset, opacity: 0.92 }}
      whileInView={{ y: 0, opacity: 1 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: 0.52, delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MotionStaggerGrid({
  children,
  className,
  staggerDelay = 0.07,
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
              hidden: { y: 18, scale: 0.985, opacity: 0.92 },
              visible: {
                y: 0,
                scale: 1,
                opacity: 1,
                transition: {
                  duration: 0.46,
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
      whileHover={prefersReducedMotion ? undefined : { y: -5 }}
      transition={{ type: "spring", stiffness: 340, damping: 26 }}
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

    const startValue = Math.max(0, Math.floor(value * 0.2));
    const controls = animate(startValue, value, {
      duration: 0.95,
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
                  item.active ? "bg-[#E24A22]" : "bg-[#0B0D11]/55"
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
      <svg viewBox="0 0 460 190" fill="none" className="h-48 w-full sm:h-52" aria-hidden="true">
        <rect x="20" y="42" width="116" height="104" rx="14" stroke="rgba(255,255,255,0.18)" fill="rgba(255,255,255,0.03)" />
        <motion.rect
          x="172"
          y="26"
          width="116"
          height="136"
          rx="14"
          stroke="#E24A22"
          strokeWidth="1.6"
          fill="rgba(226,74,34,0.14)"
          initial={prefersReducedMotion ? undefined : { scale: 0.95 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.38, ease: EASE_OUT_EXPO }}
        />
        <rect x="324" y="42" width="116" height="104" rx="14" stroke="rgba(255,255,255,0.18)" fill="rgba(255,255,255,0.03)" />

        <motion.path
          d="M136 94H172"
          stroke="#FF8F66"
          strokeWidth="1.85"
          strokeDasharray="4 4"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45 }}
        />
        <motion.path
          d="M288 94H324"
          stroke="#FF8F66"
          strokeWidth="1.85"
          strokeDasharray="4 4"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45, delay: 0.12 }}
        />
        <motion.circle
          cx="154"
          cy="94"
          r="4"
          fill="#FF8F66"
          animate={prefersReducedMotion ? undefined : { x: [-12, 12, -12] }}
          transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
        />
        <text x="78" y="86" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontFamily="monospace">Select Tier</text>
        <text x="78" y="106" textAnchor="middle" fill="rgba(255,255,255,0.56)" fontSize="10" fontFamily="monospace">Capacity Check</text>
        <text x="230" y="82" textAnchor="middle" fill="#FFFFFF" fontSize="12.5" fontFamily="monospace">Seat Lock</text>
        <text x="230" y="102" textAnchor="middle" fill="#FF8F66" fontSize="10.5" fontFamily="monospace">10:00 TTL</text>
        <text x="230" y="122" textAnchor="middle" fill="rgba(255,255,255,0.6)" fontSize="9.5" fontFamily="monospace">Active Hold</text>
        <text x="382" y="86" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontFamily="monospace">Confirm</text>
        <text x="382" y="106" textAnchor="middle" fill="rgba(255,255,255,0.56)" fontSize="10" fontFamily="monospace">Issue Pass</text>
      </svg>
    );
  }

  if (phaseId === "payments") {
    return (
      <svg viewBox="0 0 460 190" fill="none" className="h-48 w-full sm:h-52" aria-hidden="true">
        <rect x="20" y="38" width="128" height="114" rx="14" stroke="rgba(255,255,255,0.18)" fill="rgba(255,255,255,0.03)" />
        <rect x="182" y="38" width="128" height="114" rx="14" stroke="#E24A22" strokeWidth="1.6" fill="rgba(226,74,34,0.12)" />
        <rect x="344" y="38" width="96" height="114" rx="14" stroke="rgba(255,255,255,0.18)" fill="rgba(255,255,255,0.03)" />
        <path d="M148 95H182" stroke="#FF8F66" strokeWidth="1.85" />
        <path d="M310 95H344" stroke="#FF8F66" strokeWidth="1.85" />
        <motion.rect
          x="198"
          y="114"
          width="96"
          height="16"
          rx="5"
          fill="rgba(226,74,34,0.32)"
          initial={prefersReducedMotion ? undefined : { scaleX: 0.2 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.52, ease: EASE_OUT_EXPO }}
          style={{ originX: "198px" }}
        />
        <text x="84" y="82" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontFamily="monospace">Checkout Key</text>
        <text x="84" y="102" textAnchor="middle" fill="rgba(255,255,255,0.55)" fontSize="10" fontFamily="monospace">1 Active Attempt</text>
        <text x="246" y="76" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontFamily="monospace">HMAC Webhook</text>
        <text x="246" y="96" textAnchor="middle" fill="#FF8F66" fontSize="10" fontFamily="monospace">Verified Signature</text>
        <text x="246" y="125" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace">Guarded Refund</text>
        <text x="392" y="88" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontFamily="monospace">Captured</text>
        <text x="392" y="108" textAnchor="middle" fill="rgba(255,255,255,0.55)" fontSize="10" fontFamily="monospace">Immutable</text>
      </svg>
    );
  }

  if (phaseId === "gates") {
    return (
      <svg viewBox="0 0 460 190" fill="none" className="h-48 w-full sm:h-52" aria-hidden="true">
        <motion.circle
          cx="114"
          cy="95"
          r="58"
          stroke="rgba(255,255,255,0.22)"
          strokeDasharray="5 5"
          animate={prefersReducedMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 30, ease: "linear", repeat: Infinity }}
          style={{ originX: "114px", originY: "95px" }}
        />
        <circle
          cx="114"
          cy="95"
          r="33"
          stroke="#E24A22"
          strokeWidth="1.6"
          fill="rgba(226,74,34,0.16)"
        />
        <motion.path
          d="M172 95H254"
          stroke="#FF8F66"
          strokeWidth="1.85"
          initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
        />
        <rect x="254" y="38" width="182" height="114" rx="14" stroke="rgba(255,255,255,0.22)" fill="rgba(255,255,255,0.03)" />
        <line x1="278" y1="80" x2="408" y2="80" stroke="rgba(255,255,255,0.38)" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="278" y1="101" x2="384" y2="101" stroke="#E24A22" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="278" y1="122" x2="354" y2="122" stroke="rgba(255,255,255,0.26)" strokeWidth="2.5" strokeLinecap="round" />
        <text x="114" y="99" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontFamily="monospace">Signed QR</text>
        <text x="345" y="59" textAnchor="middle" fill="rgba(255,255,255,0.82)" fontSize="10.5" fontFamily="monospace">Gate &amp; Offline Sync</text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 460 190" fill="none" className="h-48 w-full sm:h-52" aria-hidden="true">
      <path
        d="M32 142L122 104L212 114L310 56L426 38V154H32V142Z"
        fill="rgba(226,74,34,0.16)"
      />
      <motion.path
        d="M32 142L122 104L212 114L310 56L426 38"
        stroke="#E24A22"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={prefersReducedMotion ? undefined : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.78, ease: EASE_OUT_EXPO }}
      />
      <line x1="32" y1="154" x2="426" y2="154" stroke="rgba(255,255,255,0.22)" />
      <circle cx="122" cy="104" r="4.5" fill="#FFFFFF" />
      <circle cx="212" cy="114" r="4.5" fill="#FFFFFF" />
      <circle cx="310" cy="56" r="4.5" fill="#FFFFFF" />
      <circle cx="426" cy="38" r="5.5" fill="#E24A22" />
      <text x="32" y="30" fill="rgba(255,255,255,0.72)" fontSize="10.5" fontFamily="monospace">Gross Sales → Net Settlement</text>
    </svg>
  );
}

export function OperationsInteractiveShowcase() {
  const prefersReducedMotion = useReducedMotion();
  const [activeId, setActiveId] = useState<(typeof OPERATIONS_PHASES)[number]["id"]>("holds");
  const activePhase = OPERATIONS_PHASES.find((phase) => phase.id === activeId) ?? OPERATIONS_PHASES[0];

  return (
    <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-stretch">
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
              className={`group relative flex min-h-14 flex-1 cursor-pointer items-start gap-4 px-5 py-6 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
                isActive
                  ? "bg-white/[0.07] text-white"
                  : "text-white/70 hover:bg-white/[0.03] hover:text-white"
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="ops-active-indicator"
                  transition={{ type: "spring", stiffness: 360, damping: 30 }}
                  className="absolute inset-y-0 left-0 w-[3px] bg-[#E24A22]"
                  aria-hidden="true"
                />
              ) : null}
              <span
                className={`pt-0.5 font-mono text-sm tabular-nums ${
                  isActive ? "text-[#FF8F66]" : "text-white/45"
                }`}
              >
                {phase.number}.
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-lg font-bold tracking-tight">
                    {phase.title}
                  </p>
                  <ArrowRight
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                      isActive
                        ? "translate-x-0 text-[#FF8F66]"
                        : "-translate-x-1 opacity-0 group-hover:translate-x-0 group-hover:opacity-65"
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-white/70">
                  {phase.summary}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-white/14 bg-[#12161F] p-6 sm:p-8 lg:p-9">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activePhase.id}
            initial={prefersReducedMotion ? undefined : { opacity: 0.01, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
            className="flex h-full flex-col justify-between gap-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
              <div>
                <p className="font-mono text-xs tracking-wider text-[#FF8F66] tabular-nums">
                  Stage {activePhase.number} · {activePhase.kicker}
                </p>
                <h3 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white">
                  {activePhase.title}
                </h3>
              </div>
              <Link
                href="/register"
                className="group/link inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-white transition-colors hover:border-[#E24A22] hover:bg-[#E24A22]"
              >
                Open organizer tools
                <ArrowUpRight
                  className="h-3.5 w-3.5 transition-transform duration-150 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0B0D11]/80 p-4 sm:p-6">
              <OperationsDiagram phaseId={activePhase.id} />
            </div>

            <div className="space-y-6">
              <ul className="grid gap-3 sm:grid-cols-2">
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

              <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-5 sm:grid-cols-3">
                {activePhase.metrics.map((metric) => (
                  <div key={metric.label} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                    <p className="text-xs text-white/55">{metric.label}</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-white tabular-nums sm:text-base">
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

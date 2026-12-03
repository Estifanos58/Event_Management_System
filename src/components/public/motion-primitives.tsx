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
import { ArrowUpRight } from "lucide-react";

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

export function HeroKineticStage({
  liveCount,
  regionCount,
  featuredTitle,
  featuredRegion,
  featuredSchedule,
  featuredHref,
}: {
  liveCount: number;
  regionCount: number;
  featuredTitle: string;
  featuredRegion: string;
  featuredSchedule: string;
  featuredHref: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start start", "end start"],
  });
  const scrollImageY = useTransform(scrollYProgress, [0, 1], [0, 34]);
  const scrollImageScale = useTransform(scrollYProgress, [0, 1], [1.05, 1.12]);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const springX = useSpring(pointerX, { stiffness: 130, damping: 24 });
  const springY = useSpring(pointerY, { stiffness: 130, damping: 24 });

  const imageX = useTransform(springX, [-0.5, 0.5], [-10, 10]);
  const imageY = useTransform(springY, [-0.5, 0.5], [-8, 8]);
  const vectorX = useTransform(springX, [-0.5, 0.5], [18, -18]);
  const vectorY = useTransform(springY, [-0.5, 0.5], [14, -14]);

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
      className="group relative flex h-full min-h-[390px] flex-col justify-between overflow-hidden rounded-2xl border border-[#0B0D11]/12 bg-[#0B0D11] shadow-md"
    >
      <motion.div
        style={{ x: imageX, y: scrollImageY, scale: scrollImageScale }}
        className="absolute inset-0"
      >
        <motion.div style={{ y: imageY }} className="h-full w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/hero-gathering.jpg"
            alt="Sunlit architectural conference hall and outdoor amphitheater"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </motion.div>
        <div className="absolute inset-0 bg-linear-to-t from-[#0B0D11]/92 via-[#0B0D11]/35 to-[#0B0D11]/15" />
      </motion.div>

      <motion.svg
        aria-hidden="true"
        viewBox="0 0 640 420"
        fill="none"
        style={{ x: vectorX, y: vectorY }}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-60"
      >
        <motion.circle
          cx="500"
          cy="108"
          r="94"
          stroke="#F8F8F6"
          strokeOpacity="0.28"
          strokeWidth="1"
          strokeDasharray="6 8"
          animate={prefersReducedMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 48, ease: "linear", repeat: Infinity }}
          style={{ originX: "500px", originY: "108px" }}
        />
        <motion.circle
          cx="500"
          cy="108"
          r="142"
          stroke="#E24A22"
          strokeOpacity="0.58"
          strokeWidth="1.25"
          strokeDasharray="16 24"
          animate={prefersReducedMotion ? undefined : { rotate: -360 }}
          transition={{ duration: 64, ease: "linear", repeat: Infinity }}
          style={{ originX: "500px", originY: "108px" }}
        />
        <motion.line
          x1="44"
          y1="70"
          x2="288"
          y2="70"
          stroke="#F8F8F6"
          strokeOpacity="0.34"
          strokeWidth="1"
          initial={{ scaleX: 0.25 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.85, delay: 0.15, ease: EASE_OUT_EXPO }}
          style={{ originX: "44px" }}
        />
        <circle cx="500" cy="108" r="3" fill="#E24A22" />
      </motion.svg>

      <div className="relative z-10 flex items-center justify-between gap-4 p-6 text-xs font-medium text-[#F8F8F6]/85">
        <span className="font-mono text-[11px] tracking-wider text-white/80">
          Schedule Index
        </span>
        <span className="font-mono tabular-nums text-[#F8F8F6]/90">
          {liveCount} upcoming · {regionCount} hubs
        </span>
      </div>

      <motion.div
        initial={{ y: 10 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.48, delay: 0.16, ease: EASE_OUT_EXPO }}
        className="relative z-10 border-t border-white/15 bg-[#0B0D11]/72 p-6 backdrop-blur-md"
      >
        <p className="font-mono text-[11px] tracking-wider text-[#FF8F66]">
          Highlighted Gathering
        </p>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold leading-snug text-white">
              {featuredTitle}
            </h2>
            <p className="mt-1 text-xs text-white/75 tabular-nums">
              {featuredSchedule} · {featuredRegion}
            </p>
          </div>
          <Link
            href={featuredHref}
            className="group/btn inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#F8F8F6] px-3.5 text-xs font-semibold text-[#0B0D11] transition-colors duration-150 hover:bg-[#E24A22] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
          >
            Inspect event
            <ArrowUpRight
              className="h-3.5 w-3.5 transition-transform duration-150 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>
      </motion.div>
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
    title: "Concurrent Ticket Holds",
    summary:
      "Atomic inventory reservations lock seats per tier during checkout with idempotent payment processing and automatic expiry release.",
    metrics: [
      { label: "Hold window", value: "10 min TTL" },
      { label: "Deduplication", value: "Idempotent keys" },
    ],
  },
  {
    id: "gates",
    number: "02",
    title: "Gate & Offline Sync",
    summary:
      "Cryptographically signed QR verification enforces ticket-class gate permissions and reconciles burst scans seamlessly after offline venue dropouts.",
    metrics: [
      { label: "Verification", value: "Signed QR payloads" },
      { label: "Resilience", value: "Offline queue sync" },
    ],
  },
  {
    id: "settlements",
    number: "03",
    title: "Auditable Settlements",
    summary:
      "Every completed order, platform fee, guarded refund, and payout cycle writes to an immutable organization ledger across regional currencies.",
    metrics: [
      { label: "Accounting", value: "Per-event ledger" },
      { label: "Governance", value: "Audit-logged payouts" },
    ],
  },
] as const;

function OperationsDiagram({ phaseId }: { phaseId: (typeof OPERATIONS_PHASES)[number]["id"] }) {
  if (phaseId === "holds") {
    return (
      <svg viewBox="0 0 360 150" fill="none" className="h-36 w-full" aria-hidden="true">
        <rect x="14" y="34" width="92" height="82" rx="10" stroke="rgba(255,255,255,0.22)" />
        <rect x="134" y="22" width="92" height="106" rx="10" stroke="#E24A22" strokeWidth="1.5" fill="rgba(226,74,34,0.08)" />
        <rect x="254" y="34" width="92" height="82" rx="10" stroke="rgba(255,255,255,0.22)" />
        <path d="M106 75H134" stroke="#FF8F66" strokeWidth="1.5" strokeDasharray="4 4" />
        <path d="M226 75H254" stroke="#FF8F66" strokeWidth="1.5" strokeDasharray="4 4" />
        <text x="60" y="72" textAnchor="middle" fill="rgba(255,255,255,0.85)" fontSize="11" fontFamily="monospace">Reserve</text>
        <text x="60" y="88" textAnchor="middle" fill="rgba(255,255,255,0.45)" fontSize="9" fontFamily="monospace">Seat Lock</text>
        <text x="180" y="70" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontFamily="monospace">Verify</text>
        <text x="180" y="88" textAnchor="middle" fill="#FF8F66" fontSize="9" fontFamily="monospace">Idempotent</text>
        <text x="300" y="72" textAnchor="middle" fill="rgba(255,255,255,0.85)" fontSize="11" fontFamily="monospace">Issue</text>
        <text x="300" y="88" textAnchor="middle" fill="rgba(255,255,255,0.45)" fontSize="9" fontFamily="monospace">Signed QR</text>
      </svg>
    );
  }

  if (phaseId === "gates") {
    return (
      <svg viewBox="0 0 360 150" fill="none" className="h-36 w-full" aria-hidden="true">
        <circle cx="96" cy="75" r="46" stroke="rgba(255,255,255,0.18)" strokeDasharray="5 5" />
        <circle cx="96" cy="75" r="24" stroke="#E24A22" strokeWidth="1.5" fill="rgba(226,74,34,0.1)" />
        <path d="M142 75H222" stroke="#FF8F66" strokeWidth="1.5" />
        <rect x="222" y="34" width="120" height="82" rx="10" stroke="rgba(255,255,255,0.22)" />
        <line x1="240" y1="62" x2="324" y2="62" stroke="rgba(255,255,255,0.35)" strokeWidth="2" strokeLinecap="round" />
        <line x1="240" y1="78" x2="306" y2="78" stroke="#E24A22" strokeWidth="2" strokeLinecap="round" />
        <line x1="240" y1="94" x2="292" y2="94" stroke="rgba(255,255,255,0.22)" strokeWidth="2" strokeLinecap="round" />
        <text x="96" y="79" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontFamily="monospace">QR</text>
        <text x="282" y="49" textAnchor="middle" fill="rgba(255,255,255,0.75)" fontSize="9" fontFamily="monospace">Gate Ledger</text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 360 150" fill="none" className="h-36 w-full" aria-hidden="true">
      <path d="M24 114L96 86L164 96L238 46L336 32" stroke="#E24A22" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24 114L96 86L164 96L238 46L336 32V126H24V114Z" fill="rgba(226,74,34,0.12)" />
      <line x1="24" y1="126" x2="336" y2="126" stroke="rgba(255,255,255,0.2)" />
      <circle cx="96" cy="86" r="3.5" fill="#FFFFFF" />
      <circle cx="164" cy="96" r="3.5" fill="#FFFFFF" />
      <circle cx="238" cy="46" r="3.5" fill="#FFFFFF" />
      <circle cx="336" cy="32" r="4.5" fill="#E24A22" />
    </svg>
  );
}

export function OperationsInteractiveShowcase() {
  const [activeId, setActiveId] = useState<(typeof OPERATIONS_PHASES)[number]["id"]>("holds");
  const activePhase = OPERATIONS_PHASES.find((phase) => phase.id === activeId) ?? OPERATIONS_PHASES[0];

  return (
    <div className="grid gap-6 lg:grid-cols-[0.92fr_1.08fr]">
      <div className="flex flex-col divide-y divide-white/10 border-y border-white/10" role="tablist" aria-label="Operational workflow stages">
        {OPERATIONS_PHASES.map((phase) => {
          const isActive = phase.id === activeId;
          return (
            <button
              key={phase.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveId(phase.id)}
              className={`group relative flex items-start gap-4 px-4 py-5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
                isActive ? "bg-white/[0.05] text-white" : "text-white/65 hover:bg-white/[0.025] hover:text-white"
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
              <span className={`font-mono text-xs pt-0.5 tabular-nums ${isActive ? "text-[#FF8F66]" : "text-white/40"}`}>
                {phase.number}.
              </span>
              <div className="min-w-0">
                <p className="font-display text-base font-bold tracking-tight">
                  {phase.title}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-white/60 line-clamp-2">
                  {phase.summary}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-white/[0.035] p-6 sm:p-7">
        <AnimatePresence mode="wait">
          <motion.div
            key={activePhase.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            className="flex h-full flex-col justify-between gap-6"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <span className="font-mono text-xs text-[#FF8F66] tabular-nums">
                Stage {activePhase.number}
              </span>
              <span className="text-xs font-medium text-white/65">
                {activePhase.title}
              </span>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0B0D11]/60 p-4">
              <OperationsDiagram phaseId={activePhase.id} />
            </div>

            <div>
              <p className="text-sm leading-relaxed text-white/80">
                {activePhase.summary}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-4">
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

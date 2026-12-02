"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import {
  animate,
  motion,
  MotionConfig,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function PublicMotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function MotionReveal({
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
      initial={{ opacity: 0.9, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.4, delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MotionStaggerGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.08 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.055,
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
        hidden: { opacity: 0.88, y: 16 },
        visible: {
          opacity: 1,
          y: 0,
          transition: {
            duration: 0.36,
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

export function MotionMetricCounter({
  value,
  suffix = "",
}: {
  value: number;
  suffix?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [animatedValue, setAnimatedValue] = useState(value);

  useEffect(() => {
    if (prefersReducedMotion || value <= 0) {
      return;
    }

    const startValue = Math.max(0, Math.floor(value * 0.45));
    const controls = animate(startValue, value, {
      duration: 0.75,
      ease: EASE_OUT_EXPO,
      onUpdate: (latest) => {
        setAnimatedValue(Math.round(latest));
      },
    });

    return () => controls.stop();
  }, [value, prefersReducedMotion]);

  const renderedValue = prefersReducedMotion || value <= 0 ? value : animatedValue;

  return (
    <span className="font-mono tabular-nums">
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
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const springX = useSpring(pointerX, { stiffness: 120, damping: 24 });
  const springY = useSpring(pointerY, { stiffness: 120, damping: 24 });

  const imageX = useTransform(springX, [-0.5, 0.5], [-8, 8]);
  const imageY = useTransform(springY, [-0.5, 0.5], [-6, 6]);
  const vectorX = useTransform(springX, [-0.5, 0.5], [14, -14]);
  const vectorY = useTransform(springY, [-0.5, 0.5], [10, -10]);

  return (
    <div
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
      className="relative flex h-full min-h-[360px] flex-col justify-between overflow-hidden rounded-2xl border border-[#0F1419]/12 bg-[#0F1419] shadow-lg"
    >
      <motion.div
        style={prefersReducedMotion ? undefined : { x: imageX, y: imageY }}
        className="absolute inset-0 scale-105"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/hero-gathering.jpg"
          alt="Sunlit architectural conference hall and outdoor amphitheater"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-t from-[#0F1419]/90 via-[#0F1419]/35 to-[#0F1419]/20" />
      </motion.div>

      <motion.svg
        aria-hidden="true"
        viewBox="0 0 640 420"
        fill="none"
        style={prefersReducedMotion ? undefined : { x: vectorX, y: vectorY }}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
      >
        <motion.circle
          cx="490"
          cy="110"
          r="92"
          stroke="#FAF9F6"
          strokeOpacity="0.28"
          strokeWidth="1"
          strokeDasharray="6 8"
          animate={prefersReducedMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 48, ease: "linear", repeat: Infinity }}
          style={{ originX: "490px", originY: "110px" }}
        />
        <motion.circle
          cx="490"
          cy="110"
          r="138"
          stroke="#D94E28"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeDasharray="14 22"
          animate={prefersReducedMotion ? undefined : { rotate: -360 }}
          transition={{ duration: 64, ease: "linear", repeat: Infinity }}
          style={{ originX: "490px", originY: "110px" }}
        />
        <motion.line
          x1="48"
          y1="72"
          x2="280"
          y2="72"
          stroke="#FAF9F6"
          strokeOpacity="0.32"
          strokeWidth="1"
          initial={{ scaleX: 0.4, opacity: 0.2 }}
          animate={{ scaleX: 1, opacity: 0.45 }}
          transition={{ duration: 0.9, ease: EASE_OUT_EXPO }}
          style={{ originX: "48px" }}
        />
        <circle cx="490" cy="110" r="3" fill="#D94E28" />
      </motion.svg>

      <div className="relative z-10 flex items-center justify-between gap-4 p-6 text-xs font-medium text-[#FAF9F6]/85">
        <span className="font-mono uppercase tracking-[0.16em]">
          Schedule Index
        </span>
        <span className="font-mono tabular-nums text-[#FAF9F6]/90">
          {liveCount} upcoming · {regionCount} hubs
        </span>
      </div>

      <motion.div
        initial={{ opacity: 0.92, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.1, ease: EASE_OUT_EXPO }}
        className="relative z-10 border-t border-white/15 bg-[#0F1419]/65 p-6 backdrop-blur-md"
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#FDBA74]">
          Highlighted Gathering
        </p>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold leading-snug text-white">
              {featuredTitle}
            </h2>
            <p className="mt-1 text-xs text-white/75 tabular-nums">
              {featuredSchedule} · {featuredRegion}
            </p>
          </div>
          <Link
            href={featuredHref}
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-[#FAF9F6] px-3.5 text-xs font-semibold text-[#0F1419] transition-colors duration-150 hover:bg-[#D94E28] hover:text-white"
          >
            Inspect event
          </Link>
        </div>
      </motion.div>
    </div>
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
      className="flex items-center gap-1.5 overflow-x-auto border-b border-[#E6E3DC] pb-2"
    >
      {items.map((item) => (
        <Link
          key={item.value}
          href={item.href}
          className={`relative shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28] ${
            item.active ? "text-[#FAF9F6]" : "text-[#5C636E] hover:text-[#0F1419]"
          }`}
        >
          {item.active ? (
            <motion.span
              layoutId={layoutIdPrefix}
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
              className="absolute inset-0 rounded-lg bg-[#0F1419]"
              aria-hidden="true"
            />
          ) : null}
          <span className="relative z-10">{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

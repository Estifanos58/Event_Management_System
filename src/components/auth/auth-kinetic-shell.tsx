"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  motion,
  MotionConfig,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

const WORKFLOW_PILLARS = [
  {
    index: "01",
    title: "Atomic Seat Holds",
    detail: "Idempotent checkout locks and instant release.",
  },
  {
    index: "02",
    title: "Signed QR Gates",
    detail: "Fast entry verification with offline sync.",
  },
  {
    index: "03",
    title: "Audited Ledger",
    detail: "Organization payouts and full event history.",
  },
] as const;

export function AuthKineticShell({ children }: { children: ReactNode }) {
  const prefersReducedMotion = useReducedMotion();
  const [activePillar, setActivePillar] = useState(0);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const springX = useSpring(pointerX, { stiffness: 120, damping: 24 });
  const springY = useSpring(pointerY, { stiffness: 120, damping: 24 });

  const backdropX = useTransform(springX, [-0.5, 0.5], [-10, 10]);
  const backdropY = useTransform(springY, [-0.5, 0.5], [-8, 8]);
  const vectorX = useTransform(springX, [-0.5, 0.5], [16, -16]);
  const vectorY = useTransform(springY, [-0.5, 0.5], [12, -12]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="min-h-screen w-full bg-[#F8F8F6] text-[#0B0D11] lg:grid lg:grid-cols-[0.95fr_1.05fr]"
        id="main-content"
      >
        <aside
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
          className="relative hidden flex-col justify-between overflow-hidden bg-[#0B0D11] p-10 text-[#F8F8F6] lg:flex xl:p-14"
        >
          <motion.div
            style={prefersReducedMotion ? undefined : { x: backdropX, y: backdropY, scale: 1.05 }}
            className="pointer-events-none absolute inset-0"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/hero-gathering.jpg"
              alt="Architectural venue interior"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover opacity-28"
            />
            <div className="absolute inset-0 bg-linear-to-b from-[#0B0D11]/90 via-[#0B0D11]/72 to-[#0B0D11]/96" />
          </motion.div>

          <motion.svg
            aria-hidden="true"
            viewBox="0 0 600 600"
            fill="none"
            style={prefersReducedMotion ? undefined : { x: vectorX, y: vectorY }}
            className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
          >
            <motion.circle
              cx="450"
              cy="170"
              r="116"
              stroke="#F8F8F6"
              strokeOpacity="0.2"
              strokeWidth="1"
              strokeDasharray="6 8"
              animate={prefersReducedMotion ? undefined : { rotate: 360 }}
              transition={{ duration: 54, ease: "linear", repeat: Infinity }}
              style={{ originX: "450px", originY: "170px" }}
            />
            <motion.circle
              cx="450"
              cy="170"
              r="176"
              stroke="#E24A22"
              strokeOpacity="0.48"
              strokeWidth="1.25"
              strokeDasharray="16 24"
              animate={prefersReducedMotion ? undefined : { rotate: -360 }}
              transition={{ duration: 72, ease: "linear", repeat: Infinity }}
              style={{ originX: "450px", originY: "170px" }}
            />
            <motion.line
              x1="48"
              y1="112"
              x2="260"
              y2="112"
              stroke="#F8F8F6"
              strokeOpacity="0.24"
              strokeWidth="1"
              initial={{ scaleX: 0.25 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.85, ease: EASE_OUT_EXPO }}
              style={{ originX: "48px" }}
            />
            <circle cx="450" cy="170" r="3.5" fill="#E24A22" />
          </motion.svg>

          <div className="relative z-10 flex items-center justify-between gap-4">
            <Link
              href="/"
              className="group inline-flex items-center gap-2 whitespace-nowrap text-xs font-semibold text-white/85 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
            >
              <ArrowLeft
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:-translate-x-0.5"
                aria-hidden="true"
              />
              Back to Event Empire
            </Link>
            <span className="font-mono text-[11px] tracking-wider text-white/55">
              Operations Registry
            </span>
          </div>

          <motion.div
            initial={{ y: 14 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
            className="relative z-10 my-auto max-w-lg py-10"
          >
            <p className="font-mono text-xs tracking-wider text-[#FF8F66]">
              Unified Event Workspace
            </p>
            <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-white xl:text-[2.75rem]">
              Run every gathering from ticket release to gate check-in.
            </h1>
            <p className="mt-5 text-sm leading-relaxed text-white/75 sm:text-base">
              Manage attendee bookings, multi-tier passes, staff scan gates, and auditable settlements in one timezone-accurate control plane.
            </p>
          </motion.div>

          <div className="relative z-10 grid grid-cols-3 gap-4 border-t border-white/15 pt-6">
            {WORKFLOW_PILLARS.map((pillar, idx) => {
              const isSelected = idx === activePillar;
              return (
                <button
                  key={pillar.index}
                  type="button"
                  onMouseEnter={() => setActivePillar(idx)}
                  onFocus={() => setActivePillar(idx)}
                  className="group relative pt-3 text-left focus-visible:outline-none"
                >
                  {isSelected ? (
                    <motion.span
                      layoutId="auth-pillar-line"
                      transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      className="absolute inset-x-0 top-0 h-[2px] bg-[#E24A22]"
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      className="absolute inset-x-0 top-0 h-px bg-white/15"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`font-mono text-[11px] tabular-nums transition-colors ${
                      isSelected ? "text-[#FF8F66]" : "text-white/45"
                    }`}
                  >
                    {pillar.index}.
                  </span>
                  <p className="mt-1 font-display text-xs font-bold text-white">
                    {pillar.title}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-white/60">
                    {pillar.detail}
                  </p>
                </button>
              );
            })}
          </div>
        </aside>

        <main className="flex min-h-screen flex-col justify-between px-6 py-8 sm:px-10 lg:px-14">
          <div className="flex items-center justify-between gap-4 lg:hidden">
            <Link
              href="/"
              className="font-display text-base font-extrabold tracking-tight text-[#0B0D11]"
            >
              Event Empire
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#575B66] transition-colors hover:text-[#0B0D11]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back home
            </Link>
          </div>

          <div className="mx-auto my-auto w-full max-w-[440px] py-8">
            <motion.div
              initial={{ y: 12 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
              className="rounded-2xl border border-[#E4E4DE] bg-white p-7 shadow-sm sm:p-9"
            >
              {children}
            </motion.div>
          </div>

          <div className="mx-auto flex w-full max-w-[440px] items-center justify-between border-t border-[#E4E4DE] pt-4 text-xs text-[#575B66]">
            <Link
              href="/discover"
              className="inline-flex items-center gap-1 font-medium transition-colors hover:text-[#0B0D11]"
            >
              Browse events
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/contact"
              className="font-medium transition-colors hover:text-[#0B0D11]"
            >
              Need support?
            </Link>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}

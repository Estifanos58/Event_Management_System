"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SlidersHorizontal, ChevronDown } from "lucide-react";

export function DiscoverFilterShell({
  activeCount,
  children,
}: {
  activeCount: number;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(activeCount > 0);
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="rounded-2xl border border-[#E4E4DE] bg-white">
      <div className="flex items-center justify-between border-b border-[#E4E4DE] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal className="h-4 w-4 text-[#E24A22]" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold tracking-tight text-[#0B0D11]">
            Refine Schedule
          </h2>
          {activeCount > 0 ? (
            <span className="font-mono text-xs font-semibold text-[#E24A22] tabular-nums">
              ({activeCount})
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-[#575B66] transition-colors hover:bg-[#F1F1EE] hover:text-[#0B0D11] xl:hidden"
        >
          {mobileOpen ? "Hide" : "Filters"}
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-200 ${
              mobileOpen ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>
      </div>

      <div className="hidden p-5 xl:block">{children}</div>

      <div className="xl:hidden">
        <AnimatePresence initial={false}>
          {mobileOpen ? (
            <motion.div
              initial={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="p-5"
            >
              {children}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

"use client";

import { useState, type ReactNode } from "react";
import { SlidersHorizontal, ChevronDown } from "lucide-react";

export function DiscoverFilterShell({
  activeCount,
  children,
}: {
  activeCount: number;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(activeCount > 0);

  return (
    <div className="rounded-xl border border-[#E6E3DC] bg-white">
      <div className="flex items-center justify-between border-b border-[#E6E3DC] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal className="h-4 w-4 text-[#D94E28]" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold tracking-tight text-[#0F1419]">
            Refine Schedule
          </h2>
          {activeCount > 0 ? (
            <span className="font-mono text-xs font-semibold text-[#D94E28] tabular-nums">
              ({activeCount})
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#5C636E] hover:bg-[#F2EFE9] hover:text-[#0F1419] xl:hidden"
        >
          {mobileOpen ? "Hide" : "Filters"}
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-150 ${
              mobileOpen ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>
      </div>

      <div className={`${mobileOpen ? "block" : "hidden"} p-5 xl:block`}>{children}</div>
    </div>
  );
}

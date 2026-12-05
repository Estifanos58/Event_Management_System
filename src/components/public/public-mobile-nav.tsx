"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Menu, X } from "lucide-react";

export type PublicNavItem = {
  href: string;
  label: string;
  active: boolean;
};

export function PublicMobileNav({
  items,
  ctaHref,
  ctaLabel,
}: {
  items: PublicNavItem[];
  ctaHref: string;
  ctaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls="public-mobile-nav-drawer"
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#DCDCD5] bg-white text-[#0B0D11] transition-colors hover:border-[#0B0D11] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
      >
        {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
      </button>

      <AnimatePresence>
        {open ? (
          <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Site navigation">
            <motion.div
              initial={prefersReducedMotion ? undefined : { opacity: 0 }}
              animate={prefersReducedMotion ? undefined : { opacity: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 bg-[#0B0D11]/55 backdrop-blur-[2px]"
            />

            <motion.nav
              id="public-mobile-nav-drawer"
              aria-label="Mobile navigation"
              initial={prefersReducedMotion ? undefined : { opacity: 0, y: -12 }}
              animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 mx-4 mt-3 overflow-hidden rounded-2xl border border-[#DCDCD5] bg-[#F8F8F6] p-4 shadow-lg"
            >
              <div className="flex items-center justify-between border-b border-[#E4E4DE] pb-3">
                <span className="font-display text-base font-extrabold tracking-tight text-[#0B0D11]">
                  Dinkinesh
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E4E4DE] bg-white text-[#0B0D11]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-3 space-y-1">
                {items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={`flex min-h-11 items-center justify-between rounded-xl px-3.5 text-sm font-semibold transition-colors ${
                      item.active
                        ? "bg-[#0B0D11] text-white"
                        : "text-[#0B0D11] hover:bg-white"
                    }`}
                  >
                    <span>{item.label}</span>
                    <ArrowUpRight className="h-4 w-4 opacity-55" aria-hidden="true" />
                  </Link>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#E4E4DE] pt-4">
                <Link
                  href="/register"
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#DCDCD5] bg-white px-4 text-sm font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11]"
                >
                  Host Event
                </Link>
                <Link
                  href={ctaHref}
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#E24A22] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#C43A16]"
                >
                  {ctaLabel}
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </motion.nav>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

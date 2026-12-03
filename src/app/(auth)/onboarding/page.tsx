"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertCircle, ArrowRight, Building2, Coins, Globe, Landmark } from "lucide-react";
import { onboardOrganizationAction } from "@/domains/identity/actions";

export default function OnboardingPage() {
  const [state, formAction, pending] = useActionState(onboardOrganizationAction, undefined);
  const prefersReducedMotion = useReducedMotion();

  return (
    <section>
      <header>
        <p className="font-mono text-xs font-medium tracking-wider text-[#E24A22]">
          Organizer Setup
        </p>
        <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-[#0B0D11] sm:text-3xl">
          Organization onboarding
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#575B66]">
          Register an organization profile to unlock event authoring, ticketing tiers, and settlement reports.
        </p>
      </header>

      <form action={formAction} className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="org-legal-name" className="block text-xs font-semibold text-[#0B0D11]">
            Legal entity name
          </label>
          <div className="relative mt-1.5 flex items-center">
            <Landmark
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#575B66]"
              aria-hidden="true"
            />
            <input
              id="org-legal-name"
              required
              name="legalName"
              type="text"
              placeholder="Addis Civic Events PLC"
              className="h-11 w-full rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] pl-10 pr-3.5 text-sm text-[#0B0D11] placeholder:text-[#575B66]/65 transition-colors focus:border-[#0B0D11] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E24A22]/25"
            />
          </div>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="org-display-name" className="block text-xs font-semibold text-[#0B0D11]">
            Public display name
          </label>
          <div className="relative mt-1.5 flex items-center">
            <Building2
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#575B66]"
              aria-hidden="true"
            />
            <input
              id="org-display-name"
              required
              name="displayName"
              type="text"
              placeholder="Civic Collective"
              className="h-11 w-full rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] pl-10 pr-3.5 text-sm text-[#0B0D11] placeholder:text-[#575B66]/65 transition-colors focus:border-[#0B0D11] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E24A22]/25"
            />
          </div>
        </div>

        <div>
          <label htmlFor="org-currency" className="block text-xs font-semibold text-[#0B0D11]">
            Default currency
          </label>
          <div className="relative mt-1.5 flex items-center">
            <Coins
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#575B66]"
              aria-hidden="true"
            />
            <input
              id="org-currency"
              required
              name="defaultCurrency"
              type="text"
              maxLength={3}
              placeholder="USD"
              className="h-11 w-full rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] pl-10 pr-3.5 font-mono text-sm uppercase text-[#0B0D11] placeholder:text-[#575B66]/65 transition-colors focus:border-[#0B0D11] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E24A22]/25"
            />
          </div>
        </div>

        <div>
          <label htmlFor="org-region" className="block text-xs font-semibold text-[#0B0D11]">
            Region
          </label>
          <div className="relative mt-1.5 flex items-center">
            <Globe
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#575B66]"
              aria-hidden="true"
            />
            <input
              id="org-region"
              required
              name="region"
              type="text"
              placeholder="US"
              className="h-11 w-full rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] pl-10 pr-3.5 text-sm text-[#0B0D11] placeholder:text-[#575B66]/65 transition-colors focus:border-[#0B0D11] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E24A22]/25"
            />
          </div>
        </div>

        <AnimatePresence initial={false}>
          {state?.error ? (
            <motion.div
              role="alert"
              initial={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800 sm:col-span-2"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{state.error}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div className="pt-2 sm:col-span-2">
          <button
            type="submit"
            disabled={pending}
            className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0B0D11] px-5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#E24A22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>{pending ? "Creating organization..." : "Create organization"}</span>
            <ArrowRight
              className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        </div>
      </form>

      <p className="mt-6 text-center text-xs text-[#575B66]">
        Just attending an event?{" "}
        <Link
          href="/discover"
          className="font-semibold text-[#E24A22] transition-colors hover:text-[#C43A16]"
        >
          Return to event directory
        </Link>
      </p>
    </section>
  );
}

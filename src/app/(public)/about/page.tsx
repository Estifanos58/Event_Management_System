import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarCheck2, Compass, ShieldCheck } from "lucide-react";
import { MotionReveal, MotionStaggerGrid, MotionStaggerItem } from "@/components/public/motion-primitives";
import { JsonLd } from "@/components/seo/json-ld";
import { listDiscoverableEvents } from "@/domains/discovery/service";
import { buildBreadcrumbJsonLd } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "About",
  description:
    "Learn how Dinkinesh unifies attendee event discovery, multi-tier ticketing, staff QR check-in operations, and auditable financial settlements.",
  alternates: {
    canonical: "/about",
  },
  openGraph: {
    type: "website",
    url: "/about",
    title: "About Dinkinesh — Event Discovery, Ticketing & Venue Operations",
    description:
      "End-to-end event infrastructure built for discovery, checkout, and gate reliability.",
    images: [
      {
        url: "/images/hero-gathering.jpg",
        width: 1200,
        height: 630,
        alt: "About Dinkinesh event platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "About Dinkinesh — Event Discovery, Ticketing & Venue Operations",
    description:
      "End-to-end event infrastructure built for discovery, checkout, and gate reliability.",
    images: ["/images/hero-gathering.jpg"],
  },
};

export default async function AboutPage() {
  const discoverSnapshot = await listDiscoverableEvents({
    page: "1",
    pageSize: "1",
    sort: "relevance",
  }).catch(() => null);

  const publishedEventCount = discoverSnapshot?.total;

  return (
    <div className="space-y-8">
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "About", path: "/about" },
        ])}
      />
      <MotionReveal>
        <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-10">
          <p className="font-mono text-xs font-medium tracking-wider text-[#E24A22]">
            About Dinkinesh
          </p>
          <h1 className="mt-2.5 max-w-3xl font-display text-3xl font-extrabold tracking-tight text-[#0B0D11] sm:text-4xl">
            End-to-end event infrastructure built for discovery, checkout, and gate reliability.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#575B66] sm:text-base">
            The platform unifies attendee discovery, multi-tier ticketing, staff check-in operations, and financial governance in a single auditable ledger.
          </p>

          {typeof publishedEventCount === "number" ? (
            <div className="mt-6 inline-flex items-center gap-3 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] px-4 py-2.5 text-sm text-[#575B66]">
              <span>Live discovery index:</span>
              <span className="font-mono font-bold text-[#0B0D11] tabular-nums">
                {publishedEventCount} discoverable events
              </span>
            </div>
          ) : null}
        </section>
      </MotionReveal>

      <MotionStaggerGrid className="grid gap-5 md:grid-cols-3">
        <MotionStaggerItem>
          <article className="flex h-full flex-col rounded-2xl border border-[#E4E4DE] bg-white p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] text-[#E24A22]">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-5 font-display text-lg font-bold text-[#0B0D11]">
              Attendee Experience
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#575B66]">
              Discover regional and virtual events with timezone-true schedules, atomic ticket holds, and instant digital passes.
            </p>
          </article>
        </MotionStaggerItem>

        <MotionStaggerItem>
          <article className="flex h-full flex-col rounded-2xl border border-[#E4E4DE] bg-white p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] text-[#E24A22]">
              <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-5 font-display text-lg font-bold text-[#0B0D11]">
              Organizer Control
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#575B66]">
              Author multi-session programs, manage tiered capacities and phased sales windows, and monitor live ledger settlements.
            </p>
          </article>
        </MotionStaggerItem>

        <MotionStaggerItem>
          <article className="flex h-full flex-col rounded-2xl border border-[#E4E4DE] bg-white p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] text-[#E24A22]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-5 font-display text-lg font-bold text-[#0B0D11]">
              Operational Reliability
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#575B66]">
              Signed QR validation, offline-resilient gate check-ins, abuse moderation workflows, and role-scoped audit trails.
            </p>
          </article>
        </MotionStaggerItem>
      </MotionStaggerGrid>

      <MotionReveal>
        <section className="flex flex-col justify-between gap-6 rounded-2xl border border-[#0B0D11]/10 bg-[#0B0D11] p-7 text-white sm:flex-row sm:items-center">
          <div>
            <p className="font-mono text-xs tracking-wider text-[#FF8F66]">Get Started</p>
            <h2 className="mt-1.5 font-display text-xl font-bold tracking-tight text-white">
              Ready to explore live schedules or launch your own?
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/discover"
              className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#E24A22] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#C43A16]"
            >
              Browse events
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/contact"
              className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border border-white/20 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              Contact support
            </Link>
          </div>
        </section>
      </MotionReveal>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Handshake, LifeBuoy, ShieldAlert } from "lucide-react";
import { MotionReveal, MotionStaggerGrid, MotionStaggerItem } from "@/components/public/motion-primitives";
import { JsonLd } from "@/components/seo/json-ld";
import { buildBreadcrumbJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Reach the Dinkinesh operations desk for ticketing support, organizer partnerships, payment inquiries, and live gate incident escalation.",
  alternates: {
    canonical: "/contact",
  },
  openGraph: {
    type: "website",
    url: "/contact",
    title: "Contact Dinkinesh Operations Desk",
    description:
      "Dedicated support, partnership, and incident escalation channels for attendees and event organizers.",
    images: [
      {
        url: "/images/hero-banner.jpg",
        width: 1200,
        height: 630,
        alt: "Contact Dinkinesh operations desk",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Contact Dinkinesh Operations Desk",
    description:
      "Dedicated support, partnership, and incident escalation channels for attendees and event organizers.",
    images: ["/images/hero-banner.jpg"],
  },
};

export default function ContactPage() {
  return (
    <div className="space-y-8">
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Contact", path: "/contact" },
        ])}
      />
      <MotionReveal>
        <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-10">
          <p className="font-mono text-xs font-medium tracking-wider text-[#E24A22]">
            Support &amp; Escalation
          </p>
          <h1 className="mt-2.5 font-display text-3xl font-extrabold tracking-tight text-[#0B0D11] sm:text-4xl">
            Contact our operations desk
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#575B66] sm:text-base">
            Use the dedicated channel below so attendee, organizer, and security inquiries route directly to the right team.
          </p>
        </section>
      </MotionReveal>

      <MotionStaggerGrid className="grid gap-5 md:grid-cols-3">
        <MotionStaggerItem>
          <article className="flex h-full flex-col rounded-2xl border border-[#E4E4DE] bg-white p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] text-[#E24A22]">
              <LifeBuoy className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-5 font-mono text-xs uppercase tracking-wider text-[#575B66]">
              General support
            </p>
            <h2 className="mt-1.5 font-display text-lg font-bold text-[#0B0D11]">
              support@event.local
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#575B66]">
              Ticketing assistance, account access, and schedule inquiries. Response target: within 1 business day.
            </p>
          </article>
        </MotionStaggerItem>

        <MotionStaggerItem>
          <article className="flex h-full flex-col rounded-2xl border border-[#E4E4DE] bg-white p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] text-[#E24A22]">
              <Handshake className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-5 font-mono text-xs uppercase tracking-wider text-[#575B66]">
              Partnerships
            </p>
            <h2 className="mt-1.5 font-display text-lg font-bold text-[#0B0D11]">
              partners@event.local
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#575B66]">
              Regional venue collaborations, payment integrations, and enterprise organizer onboarding.
            </p>
          </article>
        </MotionStaggerItem>

        <MotionStaggerItem>
          <article className="flex h-full flex-col rounded-2xl border border-[#E4E4DE] bg-white p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] text-[#E24A22]">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-5 font-mono text-xs uppercase tracking-wider text-[#575B66]">
              Incident escalation
            </p>
            <h2 className="mt-1.5 font-display text-lg font-bold text-[#0B0D11]">
              incidents@event.local
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#575B66]">
              Priority channel for live gate check-in disruptions, payment anomalies, or urgent trust reports.
            </p>
          </article>
        </MotionStaggerItem>
      </MotionStaggerGrid>

      <MotionReveal>
        <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8">
          <h2 className="font-display text-lg font-bold text-[#0B0D11]">
            Before sending a request
          </h2>
          <ul className="mt-4 divide-y divide-[#E4E4DE] text-sm text-[#575B66]">
            <li className="py-3">
              Include your event ID, organization ID, and approximate timestamp when reporting an operational issue.
            </li>
            <li className="py-3">
              For attendee checkout or refund inquiries, attach your order or reservation reference ID.
            </li>
            <li className="py-3">
              For organizer or gate staff questions, switch to the active workspace context first to verify permissions.
            </li>
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#E4E4DE] pt-5">
            <Link
              href="/discover"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0B0D11] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#E24A22]"
            >
              Browse events
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-lg border border-[#E4E4DE] bg-[#F8F8F6] px-4 text-sm font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11]"
            >
              Sign in to workspace
            </Link>
          </div>
        </section>
      </MotionReveal>
    </div>
  );
}

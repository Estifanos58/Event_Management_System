import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import {
  ArrowUpRight,
  Calendar,
  Clock3,
  Globe,
  MapPin,
  ShieldAlert,
  Star,
} from "lucide-react";
import { EventFeedbackPanel } from "@/components/attendee/event-feedback-panel";
import { ReportTargetButton } from "@/components/moderation/report-target-button";
import {
  EventBookingSidebar,
  EventDetailHero,
  EventGalleryShowcase,
  type BookingTierItem,
} from "@/components/public/event-detail-interactive";
import {
  MotionReveal,
  MotionStaggerGrid,
  MotionStaggerItem,
} from "@/components/public/motion-primitives";
import { JsonLd } from "@/components/seo/json-ld";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import { getDiscoverableEventDetail } from "@/domains/discovery/service";
import {
  buildBreadcrumbJsonLd,
  buildEventJsonLd,
  resolveSeoImageUrl,
  truncateDescription,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

const getCachedEventDetail = cache(getDiscoverableEventDetail);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ eventId: string }>;
}): Promise<Metadata> {
  const { eventId } = await params;
  const detail = await getCachedEventDetail(eventId);

  if (!detail) {
    return {
      title: "Event Not Found",
      description: "The requested event could not be found or is no longer publicly available.",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const fallbackSummary = `${detail.title} hosted by ${detail.organizer.name} (${detail.organizer.region}). View schedule, venue details, and ticket tiers on Dinkinesh.`;
  const description = truncateDescription(detail.description ?? fallbackSummary, 160);
  const canonical = `/discover/${detail.id}`;
  const ogImage = resolveSeoImageUrl(
    detail.coverImageUrl ?? detail.galleryImages[0],
    detail.category,
    detail.id,
  );
  const isIndexable = detail.visibility === "PUBLIC";

  return {
    title: detail.title,
    description,
    alternates: {
      canonical,
    },
    robots: isIndexable
      ? { index: true, follow: true }
      : { index: false, follow: false },
    openGraph: {
      type: "website",
      url: canonical,
      title: `${detail.title} | Dinkinesh`,
      description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: detail.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${detail.title} | Dinkinesh`,
      description,
      images: [ogImage],
    },
  };
}

function formatDateTime(dateIso: string, timezone: string) {
  return formatDateTimeInTimezone(dateIso, timezone);
}

function formatMoney(amount: number, currency: string) {
  if (amount <= 0) {
    return "Free";
  }

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export default async function DiscoverEventDetailPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const detail = await getCachedEventDetail(eventId);

  if (!detail) {
    notFound();
  }

  const bookingTiers: BookingTierItem[] = detail.ticketClasses.map((ticketClass) => ({
    id: ticketClass.id,
    name: ticketClass.name,
    type: ticketClass.type,
    priceLabel: formatMoney(ticketClass.price, ticketClass.currency),
    capacity: ticketClass.capacity,
    remaining: ticketClass.remaining,
    maxOrderQuantity: ticketClass.maxOrderQuantity,
    salesStatus: ticketClass.salesStatus,
    isAvailable: ticketClass.isAvailable,
    unavailableReason: ticketClass.unavailableReason,
    salesWindowLabel: `${formatDateTime(ticketClass.salesStartAt, detail.timezone)} - ${formatDateTime(
      ticketClass.salesEndAt,
      detail.timezone,
    )}`,
  }));

  const locationSummary =
    detail.venueMode === "VIRTUAL"
      ? "Virtual broadcast"
      : detail.venueName ?? detail.venueAddress ?? "Venue to be announced";

  return (
    <div className="space-y-8">
      <JsonLd
        data={[
          buildEventJsonLd(detail),
          buildBreadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Discover", path: "/discover" },
            ...(detail.category
              ? [
                  {
                    name: detail.category,
                    path: `/discover?category=${encodeURIComponent(detail.category)}`,
                  },
                ]
              : []),
            { name: detail.title, path: `/discover/${detail.id}` },
          ]),
        ]}
      />
      <EventDetailHero
        title={detail.title}
        category={detail.category}
        venueMode={detail.venueMode}
        region={detail.organizer.region}
        organizerName={detail.organizer.name}
        formattedSchedule={formatDateTime(detail.startAt, detail.timezone)}
        availabilityLabel={detail.availability.displayLabel}
        ratingAverage={detail.feedbackSummary.ratingAverage}
        ratingCount={detail.feedbackSummary.ratingCount}
        coverImageUrl={detail.coverImageUrl ?? detail.galleryImages[0] ?? null}
      />

      <MotionReveal>
        <section
          aria-label="Key event logistics"
          className="grid divide-y divide-[#E4E4DE] rounded-2xl border border-[#E4E4DE] bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
        >
          <div className="p-5 sm:p-6">
            <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#575B66]">
              <Calendar className="h-3.5 w-3.5 text-[#E24A22]" aria-hidden="true" />
              Starts
            </p>
            <p className="mt-2 font-display text-sm font-bold text-[#0B0D11] tabular-nums">
              {formatDateTime(detail.startAt, detail.timezone)}
            </p>
          </div>

          <div className="p-5 sm:p-6">
            <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#575B66]">
              <Clock3 className="h-3.5 w-3.5 text-[#E24A22]" aria-hidden="true" />
              Ends
            </p>
            <p className="mt-2 font-display text-sm font-bold text-[#0B0D11] tabular-nums">
              {formatDateTime(detail.endAt, detail.timezone)}
            </p>
          </div>

          <div className="p-5 sm:border-t sm:border-[#E4E4DE] sm:p-6 lg:border-t-0">
            <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#575B66]">
              <MapPin className="h-3.5 w-3.5 text-[#E24A22]" aria-hidden="true" />
              Location
            </p>
            <p className="mt-2 font-display text-sm font-bold text-[#0B0D11]">
              {locationSummary}
            </p>
            {detail.venueAddress ? (
              <p className="mt-0.5 truncate text-xs text-[#575B66]">{detail.venueAddress}</p>
            ) : null}
          </div>

          <div className="p-5 sm:border-t sm:border-[#E4E4DE] sm:p-6 lg:border-t-0">
            <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#575B66]">
              <Globe className="h-3.5 w-3.5 text-[#E24A22]" aria-hidden="true" />
              Timezone &amp; Format
            </p>
            <p className="mt-2 font-mono text-sm font-bold text-[#0B0D11] tabular-nums">
              {detail.timezone}
            </p>
            <p className="mt-0.5 text-xs capitalize text-[#575B66]">
              {detail.venueMode.toLowerCase()} format · {detail.organizer.region}
            </p>
          </div>
        </section>
      </MotionReveal>

      <div className="grid gap-8 lg:grid-cols-[1.55fr_1fr] lg:items-start">
        <div className="space-y-8">
          <MotionReveal>
            <article className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4DE] pb-4">
                <div>
                  <p className="font-mono text-xs text-[#E24A22]">Briefing</p>
                  <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0B0D11]">
                    About this gathering
                  </h2>
                </div>
                <Link
                  href={`/discover${
                    detail.category ? `?category=${encodeURIComponent(detail.category)}` : ""
                  }`}
                  className="text-xs font-semibold text-[#575B66] transition-colors hover:text-[#0B0D11]"
                >
                  More in {detail.category ?? "directory"} →
                </Link>
              </div>

              <p className="mt-5 max-w-prose text-sm leading-7 text-[#575B66] sm:text-base">
                {detail.description ??
                  "Full schedule, curated sessions, and ticket tier details are listed below."}
              </p>

              {detail.virtualMeetingUrl ? (
                <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#E4E4DE] pt-5">
                  <div>
                    <p className="font-display text-sm font-bold text-[#0B0D11]">
                      Online stream &amp; remote access
                    </p>
                    <p className="mt-0.5 text-xs text-[#575B66]">
                      Direct access link published by {detail.organizer.name}.
                    </p>
                  </div>
                  <a
                    href={detail.virtualMeetingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E4E4DE] bg-[#F8F8F6] px-3.5 text-xs font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11] hover:bg-white"
                  >
                    Open access link
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#E24A22]" aria-hidden="true" />
                  </a>
                </div>
              ) : null}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4DE] pt-5">
                <div className="flex items-center gap-2 text-xs text-[#575B66]">
                  <ShieldAlert className="h-4 w-4 text-[#575B66]" aria-hidden="true" />
                  <span>Trust &amp; moderation tools</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ReportTargetButton
                    eventId={detail.id}
                    targetType="EVENT"
                    targetId={detail.id}
                    targetLabel={detail.title}
                    triggerLabel="Report event"
                    triggerClassName="h-8 rounded-lg border-[#E4E4DE] bg-[#F8F8F6] text-xs font-medium text-[#0B0D11] hover:border-[#0B0D11] hover:bg-white"
                  />
                  <ReportTargetButton
                    eventId={detail.id}
                    targetType="ORGANIZER"
                    targetId={detail.organizer.id}
                    targetLabel={detail.organizer.name}
                    triggerLabel="Report organizer"
                    triggerClassName="h-8 rounded-lg border-[#E4E4DE] bg-[#F8F8F6] text-xs font-medium text-[#0B0D11] hover:border-[#0B0D11] hover:bg-white"
                  />
                </div>
              </div>
            </article>
          </MotionReveal>

          <MotionReveal>
            <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E4E4DE] pb-4">
                <div>
                  <p className="font-mono text-xs text-[#E24A22]">Program</p>
                  <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0B0D11]">
                    Event sessions
                  </h2>
                </div>
                <span className="font-mono text-xs text-[#575B66] tabular-nums">
                  {detail.sessions.length}{" "}
                  {detail.sessions.length === 1 ? "session" : "sessions"}
                </span>
              </div>

              {detail.sessions.length === 0 ? (
                <p className="mt-5 text-sm text-[#575B66]">
                  No individual track sessions have been scheduled for this event yet.
                </p>
              ) : (
                <MotionStaggerGrid className="mt-2 divide-y divide-[#E4E4DE]">
                  {detail.sessions.map((session, index) => (
                    <MotionStaggerItem key={session.id}>
                      <article className="-mx-2 flex flex-col gap-2 rounded-xl px-2 py-4 transition-colors duration-150 hover:bg-[#F8F8F6] sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-3.5">
                          <span className="mt-0.5 font-mono text-xs font-semibold text-[#E24A22] tabular-nums">
                            {String(index + 1).padStart(2, "0")}.
                          </span>
                          <div>
                            <h3 className="font-display text-sm font-bold text-[#0B0D11]">
                              {session.title}
                            </h3>
                            <p className="mt-1 text-xs text-[#575B66]">
                              {session.room ?? "Main stage / TBA"}
                            </p>
                          </div>
                        </div>

                        <p className="pl-7 font-mono text-xs text-[#575B66] tabular-nums sm:pl-0 sm:text-right">
                          {formatDateTime(session.startAt, detail.timezone)}
                          <span className="block text-[11px] text-[#575B66]/75">
                            until {formatDateTime(session.endAt, detail.timezone)}
                          </span>
                        </p>
                      </article>
                    </MotionStaggerItem>
                  ))}
                </MotionStaggerGrid>
              )}
            </section>
          </MotionReveal>

          <MotionReveal>
            <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-[#E4E4DE] pb-4">
                <div>
                  <p className="font-mono text-xs text-[#E24A22]">Visuals</p>
                  <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0B0D11]">
                    Venue &amp; atmosphere gallery
                  </h2>
                </div>
                {detail.galleryImages.length > 0 ? (
                  <span className="font-mono text-xs text-[#575B66] tabular-nums">
                    {detail.galleryImages.length}{" "}
                    {detail.galleryImages.length === 1 ? "frame" : "frames"}
                  </span>
                ) : null}
              </div>

              <EventGalleryShowcase
                images={detail.galleryImages}
                title={detail.title}
                category={detail.category}
              />
            </section>
          </MotionReveal>

          <MotionReveal>
            <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E4DE] pb-4">
                <div>
                  <p className="font-mono text-xs text-[#E24A22]">Host Reliability</p>
                  <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0B0D11]">
                    {detail.organizer.name}
                  </h2>
                  <p className="mt-1 text-xs text-[#575B66]">
                    Regional hub: {detail.organizer.region}
                  </p>
                </div>

                <div className="flex items-center gap-2 font-mono text-sm font-bold text-[#0B0D11] tabular-nums">
                  <Star className="h-4 w-4 fill-[#E24A22] text-[#E24A22]" aria-hidden="true" />
                  <span>{detail.feedbackSummary.ratingAverage.toFixed(1)} / 5</span>
                  <span className="text-xs font-normal text-[#575B66]">
                    ({detail.feedbackSummary.ratingCount})
                  </span>
                </div>
              </div>

              <div className="mt-2 grid grid-cols-2 divide-y divide-[#E4E4DE] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                <div className="py-4 sm:pr-4">
                  <p className="text-xs text-[#575B66]">Event score</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#0B0D11] tabular-nums">
                    {detail.reputation.eventReputationScore.toFixed(2)}
                  </p>
                </div>
                <div className="py-4 pl-4 sm:px-4">
                  <p className="text-xs text-[#575B66]">Organizer score</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#0B0D11] tabular-nums">
                    {detail.reputation.organizerReputationScore.toFixed(2)}
                  </p>
                </div>
                <div className="py-4 sm:px-4">
                  <p className="text-xs text-[#575B66]">Attendance rate</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#0B0D11] tabular-nums">
                    {detail.reputation.attendanceRate.toFixed(1)}%
                  </p>
                </div>
                <div className="py-4 pl-4 sm:pl-4">
                  <p className="text-xs text-[#575B66]">Verified reviews</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#0B0D11] tabular-nums">
                    {detail.feedbackSummary.ratingCount}
                  </p>
                </div>
              </div>
            </section>
          </MotionReveal>

          <EventFeedbackPanel
            eventId={detail.id}
            initialState={{
              feedbackSummary: detail.feedbackSummary,
              feedbackEligibility: detail.feedbackEligibility,
              entries: detail.feedbackEntries,
              entryPagination: detail.feedbackEntryPagination,
              viewerFeedback: detail.viewerFeedback,
            }}
          />
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <EventBookingSidebar
            eventId={detail.id}
            availabilityLabel={detail.availability.displayLabel}
            totalCapacity={detail.availability.totalCapacity}
            soldTickets={detail.availability.soldTickets}
            activeHolds={detail.availability.activeHolds}
            remainingTickets={detail.availability.remainingTickets}
            tiers={bookingTiers}
          />
        </aside>
      </div>
    </div>
  );
}

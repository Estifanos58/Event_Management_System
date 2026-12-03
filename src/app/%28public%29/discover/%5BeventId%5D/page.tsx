import { notFound } from "next/navigation";
import { ArrowUpRight, Calendar, Clock3, MapPin, Star, Wifi } from "lucide-react";
import { EventFeedbackPanel } from "@/components/attendee/event-feedback-panel";
import { ReportTargetButton } from "@/components/moderation/report-target-button";
import {
  EventBookingSidebar,
  EventDetailHero,
  EventGalleryShowcase,
} from "@/components/public/event-detail-interactive";
import { MotionReveal } from "@/components/public/motion-primitives";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import { getDiscoverableEventDetail } from "@/domains/discovery/service";

export const dynamic = "force-dynamic";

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
  const detail = await getDiscoverableEventDetail(eventId);

  if (!detail) {
    notFound();
  }

  const bookingTiers = detail.ticketClasses.map((ticketClass) => ({
    id: ticketClass.id,
    name: ticketClass.name,
    type: ticketClass.type,
    priceLabel: formatMoney(ticketClass.price, ticketClass.currency),
    capacity: ticketClass.capacity,
    salesWindowLabel: `${formatDateTime(ticketClass.salesStartAt, detail.timezone)} — ${formatDateTime(
      ticketClass.salesEndAt,
      detail.timezone,
    )}`,
  }));

  const venueLocationLabel =
    detail.venueMode === "VIRTUAL"
      ? "Virtual broadcast"
      : detail.venueName ?? detail.venueAddress ?? "Venue details to be announced";

  return (
    <div className="space-y-10">
      <EventDetailHero
        title={detail.title}
        category={detail.category}
        venueMode={detail.venueMode}
        region={detail.organizer.region}
        organizerName={detail.organizer.name}
        formattedSchedule={formatDateTime(detail.startAt, detail.timezone)}
        availabilityLabel={detail.availability.displayLabel}
        coverImageUrl={detail.coverImageUrl ?? detail.galleryImages[0]}
      />

      <div className="grid gap-10 lg:grid-cols-[1fr_376px] lg:items-start">
        <div className="space-y-12">
          <MotionReveal>
            <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8">
              <div className="grid gap-6 border-b border-[#E4E4DE] pb-6 sm:grid-cols-2">
                <div className="flex items-start gap-3">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#E24A22]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#575B66]">Starts</p>
                    <p className="mt-1 text-sm font-semibold text-[#0B0D11] tabular-nums">
                      {formatDateTime(detail.startAt, detail.timezone)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-[#E24A22]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#575B66]">Ends</p>
                    <p className="mt-1 text-sm font-semibold text-[#0B0D11] tabular-nums">
                      {formatDateTime(detail.endAt, detail.timezone)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#E24A22]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#575B66]">Location</p>
                    <p className="mt-1 text-sm font-semibold text-[#0B0D11]">{venueLocationLabel}</p>
                    {detail.venueAddress ? (
                      <p className="mt-0.5 text-xs text-[#575B66]">{detail.venueAddress}</p>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-[#E24A22]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#575B66]">Timezone</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-[#0B0D11]">
                      {detail.timezone}
                    </p>
                    {detail.virtualMeetingUrl ? (
                      <a
                        href={detail.virtualMeetingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#E24A22] hover:text-[#C43A16]"
                      >
                        Virtual access details
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="pt-6">
                <h2 className="font-display text-xl font-bold tracking-tight text-[#0B0D11]">
                  About this event
                </h2>
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#575B66] sm:text-base">
                  {detail.description ?? "No description provided for this schedule yet."}
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[#E4E4DE] pt-5">
                  <ReportTargetButton
                    eventId={detail.id}
                    targetType="EVENT"
                    targetId={detail.id}
                    targetLabel={detail.title}
                    triggerLabel="Report event"
                    triggerClassName="border-[#E4E4DE] bg-[#F8F8F6] text-xs text-[#575B66] hover:border-[#0B0D11] hover:text-[#0B0D11]"
                  />
                  <ReportTargetButton
                    eventId={detail.id}
                    targetType="ORGANIZER"
                    targetId={detail.organizer.id}
                    targetLabel={detail.organizer.name}
                    triggerLabel="Report organizer"
                    triggerClassName="border-[#E4E4DE] bg-[#F8F8F6] text-xs text-[#575B66] hover:border-[#0B0D11] hover:text-[#0B0D11]"
                  />
                </div>
              </div>
            </section>
          </MotionReveal>

          <MotionReveal>
            <section className="space-y-5">
              <div className="flex items-baseline justify-between border-b border-[#E4E4DE] pb-3.5">
                <div>
                  <p className="font-mono text-xs text-[#E24A22]">Schedule</p>
                  <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0B0D11]">
                    Event sessions
                  </h2>
                </div>
                <span className="font-mono text-xs text-[#575B66] tabular-nums">
                  {detail.sessions.length} {detail.sessions.length === 1 ? "session" : "sessions"}
                </span>
              </div>

              {detail.sessions.length === 0 ? (
                <div className="rounded-2xl border border-[#E4E4DE] bg-white px-6 py-10 text-center">
                  <p className="text-sm text-[#575B66]">
                    No sessions have been scheduled for this event yet.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E4E4DE] rounded-2xl border border-[#E4E4DE] bg-white">
                  {detail.sessions.map((session, idx) => (
                    <article
                      key={session.id}
                      className="grid gap-3 p-5 transition-colors hover:bg-[#F8F8F6]/65 sm:grid-cols-[180px_1fr] sm:gap-6"
                    >
                      <div className="space-y-1">
                        <p className="font-mono text-xs font-semibold text-[#E24A22] tabular-nums">
                          {String(idx + 1).padStart(2, "0")}.
                        </p>
                        <p className="font-mono text-xs text-[#575B66] tabular-nums">
                          {formatDateTime(session.startAt, detail.timezone)}
                        </p>
                        <p className="font-mono text-[11px] text-[#575B66]/80 tabular-nums">
                          Ends {formatDateTime(session.endAt, detail.timezone)}
                        </p>
                      </div>

                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold text-[#0B0D11]">
                          {session.title}
                        </h3>
                        <p className="mt-1 text-xs text-[#575B66]">
                          Room: {session.room ?? "Main stage / TBA"}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </MotionReveal>

          <MotionReveal>
            <section className="space-y-5">
              <div className="flex items-baseline justify-between border-b border-[#E4E4DE] pb-3.5">
                <div>
                  <p className="font-mono text-xs text-[#E24A22]">Media</p>
                  <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0B0D11]">
                    Venue gallery
                  </h2>
                </div>
                {detail.galleryImages.length > 0 ? (
                  <span className="font-mono text-xs text-[#575B66] tabular-nums">
                    {detail.galleryImages.length} photos · Click to inspect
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
          </MotionReveal>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24">
          <EventBookingSidebar
            eventId={detail.id}
            availabilityLabel={detail.availability.displayLabel}
            totalCapacity={detail.availability.totalCapacity}
            soldTickets={detail.availability.soldTickets}
            activeHolds={detail.availability.activeHolds}
            remainingTickets={detail.availability.remainingTickets}
            tiers={bookingTiers}
          />

          <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#575B66]">Host &amp; Trust</p>
                <h2 className="mt-1 font-display text-base font-bold text-[#0B0D11]">
                  {detail.organizer.name}
                </h2>
              </div>
              <div className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[#0B0D11] tabular-nums">
                <Star className="h-4 w-4 fill-[#E24A22] text-[#E24A22]" aria-hidden="true" />
                {detail.feedbackSummary.ratingAverage.toFixed(1)}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-[#E4E4DE] pt-4 text-xs">
              <div>
                <p className="text-[#575B66]">Verified ratings</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#0B0D11] tabular-nums">
                  {detail.feedbackSummary.ratingCount}
                </p>
              </div>
              <div>
                <p className="text-[#575B66]">Attendance rate</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#0B0D11] tabular-nums">
                  {detail.reputation.attendanceRate.toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="text-[#575B66]">Event score</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#0B0D11] tabular-nums">
                  {detail.reputation.eventReputationScore.toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-[#575B66]">Organizer score</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#0B0D11] tabular-nums">
                  {detail.reputation.organizerReputationScore.toFixed(2)}
                </p>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

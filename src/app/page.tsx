import Link from "next/link";
import { ArrowRight, MapPin, Search } from "lucide-react";
import { PublicEventCard } from "@/components/public/event-card";
import { PublicFooter } from "@/components/public/public-footer";
import { PublicHeader } from "@/components/public/public-header";
import { LandingCategoryShowcase } from "@/components/public/landing-category-showcase";
import { LandingEventCarousel } from "@/components/public/landing-event-carousel";
import {
  HeroKineticStage,
  HeroTextReveal,
  MotionMetricCounter,
  MotionReveal,
  MotionStaggerGrid,
  MotionStaggerItem,
  OperationsInteractiveShowcase,
  PublicMotionProvider,
  type HeroSpotlightItem,
} from "@/components/public/motion-primitives";
import { prisma } from "@/core/db/prisma";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import {
  computePlatformScore,
  loadEventSignals,
  toDiscoveryEventCard,
} from "@/domains/discovery/ranking";
import { DISCOVERY_LIST_STATUSES, DISCOVERY_VISIBILITY } from "@/domains/discovery/schemas";
import { listDiscoverableEvents } from "@/domains/discovery/service";
import type { DiscoveryEventCard } from "@/domains/discovery/types";

export const dynamic = "force-dynamic";

function formatHeroPrice(amount: number | null, currency: string | null) {
  if (amount === null) return "Open entry";
  if (amount <= 0) return "Free entry";

  try {
    return `From ${new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency ?? "USD",
      maximumFractionDigits: 0,
    }).format(amount)}`;
  } catch {
    return `From ${amount.toFixed(0)} ${currency ?? ""}`.trim();
  }
}

async function loadLandingOverview() {
  const [
    featuredResult,
    upcomingCatalog,
    newestEventRows,
    categoryGroups,
    totalOrganizations,
    totalTickets,
    regions,
  ] = await Promise.all([
    listDiscoverableEvents({
      page: "1",
      pageSize: "6",
      sort: "popularity",
    }).catch(() => null),
    listDiscoverableEvents({
      page: "1",
      pageSize: "12",
      sort: "date",
    }).catch(() => null),
    prisma.event
      .findMany({
        where: {
          status: { in: [...DISCOVERY_LIST_STATUSES] },
          visibility: { in: [...DISCOVERY_VISIBILITY] },
          ticketSalesPaused: false,
        },
        include: {
          organization: {
            select: {
              id: true,
              displayName: true,
              region: true,
            },
          },
          ticketClasses: {
            select: {
              id: true,
              name: true,
              type: true,
              price: true,
              currency: true,
              capacity: true,
              salesStartAt: true,
              salesEndAt: true,
            },
          },
        },
        orderBy: [{ createdAt: "desc" }],
        take: 12,
      })
      .catch(() => []),
    prisma.event
      .groupBy({
        by: ["category"],
        where: {
          status: { in: [...DISCOVERY_LIST_STATUSES] },
          visibility: { in: [...DISCOVERY_VISIBILITY] },
          ticketSalesPaused: false,
        },
        _count: { _all: true },
      })
      .catch(() => []),
    prisma.organization.count().catch(() => 0),
    prisma.ticket.count().catch(() => 0),
    prisma.organization
      .findMany({
        select: { region: true },
        distinct: ["region"],
      })
      .catch(() => []),
  ]);

  const categoryCounts: Record<string, number> = {};
  for (const row of categoryGroups) {
    if (row.category) {
      categoryCounts[row.category] = row._count._all;
    }
  }

  let newlyCreatedEvents: DiscoveryEventCard[] = [];
  if (newestEventRows.length > 0) {
    const newestSignals = await loadEventSignals(newestEventRows.map((row) => row.id)).catch(
      () => new Map(),
    );
    newlyCreatedEvents = newestEventRows.map((row) => {
      const signal = newestSignals.get(row.id) ?? {
        ratingAverage: 0,
        ratingCount: 0,
        soldTickets: 0,
        usedTickets: 0,
        attendanceRate: 0,
        popularityScore: 0,
        reputationScore: 0,
        platformScore: 0,
      };
      signal.platformScore = computePlatformScore({
        ratingAverage: signal.ratingAverage,
        popularityScore: signal.popularityScore,
        attendanceRate: signal.attendanceRate,
        startAt: row.startAt,
      });
      return toDiscoveryEventCard({
        event: row,
        signal,
        recommendationScore: signal.platformScore,
        relevanceScore: signal.platformScore,
      });
    });
  }

  const upcomingEvents = (upcomingCatalog?.items ?? []).slice(0, 12);
  if (newlyCreatedEvents.length === 0) {
    newlyCreatedEvents = [...(featuredResult?.items ?? upcomingEvents)];
  }

  return {
    featuredEvents: (featuredResult?.items ?? []).slice(0, 3),
    upcomingEvents,
    newlyCreatedEvents,
    discoverableTotal: featuredResult?.total ?? upcomingCatalog?.total ?? 0,
    categoryCounts,
    organizationCount: totalOrganizations,
    ticketCount: totalTickets,
    regionCount: regions.length,
  };
}

export default async function HomePage() {
  const overview = await loadLandingOverview();
  const spotlightSource =
    overview.featuredEvents.length > 0 ? overview.featuredEvents : overview.upcomingEvents;
  const leadEvent = spotlightSource[0];

  const heroFeaturedItems: HeroSpotlightItem[] = spotlightSource.slice(0, 3).map((item) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    region: item.organizer.region,
    venueLabel:
      item.venueMode === "VIRTUAL"
        ? "Virtual broadcast"
        : item.venueName ?? item.organizer.region,
    schedule: formatDateTimeInTimezone(item.startAt, item.timezone),
    priceLabel: formatHeroPrice(item.minPrice, item.currency),
    coverImageUrl: item.coverImageUrl,
    href: `/discover/${item.id}`,
  }));

  const featuredSchedule = leadEvent
    ? formatDateTimeInTimezone(leadEvent.startAt, leadEvent.timezone)
    : "Updated daily";

  return (
    <PublicMotionProvider>
      <div className="min-h-screen bg-[#F8F8F6] text-[#0B0D11]">
        <PublicHeader activePath="home" />

        <main id="main-content">
          <section className="relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(#D5D5CC_1px,transparent_1px)] [background-size:24px_24px] opacity-55 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]"
            />
            <div className="relative mx-auto w-full max-w-7xl px-6 pb-16 pt-10 lg:pb-24 lg:pt-16">
              <div className="grid gap-10 lg:grid-cols-[1.06fr_0.94fr] lg:items-stretch">
                <div className="flex flex-col justify-center py-2">
                  <HeroTextReveal delay={0}>
                    <div className="flex items-center gap-3">
                      <span className="h-px w-7 bg-[#E24A22]" aria-hidden="true" />
                      <p className="font-mono text-xs font-medium tracking-wider text-[#E24A22]">
                        Live Event Registry
                      </p>
                    </div>
                  </HeroTextReveal>

                  <HeroTextReveal delay={0.07}>
                    <h1 className="mt-4 max-w-2xl text-balance font-display text-[clamp(2.35rem,4.1vw,3.85rem)] font-extrabold leading-[1.03] tracking-tight text-[#0B0D11]">
                      Remarkable gatherings, engineered from ticket to gate.
                    </h1>
                  </HeroTextReveal>

                  <HeroTextReveal delay={0.14}>
                    <p className="mt-5 max-w-xl text-base leading-relaxed text-[#575B66] sm:text-lg">
                      Browse technical summits, live concerts, design exhibitions, and founder roundtables across regional hubs—with local timezone schedules and instant seat holds.
                    </p>
                  </HeroTextReveal>

                  <HeroTextReveal delay={0.2}>
                    <form
                      action="/discover"
                      method="get"
                      className="mt-8 rounded-2xl border border-[#DCDCD5] bg-white p-2 shadow-sm transition-all duration-200 focus-within:border-[#0B0D11]/35 focus-within:shadow-md"
                    >
                      <div className="grid gap-2 sm:grid-cols-[1.2fr_0.9fr_auto]">
                        <label className="relative flex items-center">
                          <span className="sr-only">Search events</span>
                          <Search
                            className="pointer-events-none absolute left-3 h-4 w-4 text-[#575B66]"
                            aria-hidden="true"
                          />
                          <input
                            type="text"
                            name="q"
                            placeholder="Event, topic, or host..."
                            className="h-11 w-full rounded-lg bg-transparent pl-9 pr-3 text-sm text-[#0B0D11] placeholder:text-[#575B66]/70 focus:outline-none"
                          />
                        </label>

                        <label className="relative flex items-center border-t border-[#E4E4DE] sm:border-l sm:border-t-0">
                          <span className="sr-only">Location</span>
                          <MapPin
                            className="pointer-events-none absolute left-3 h-4 w-4 text-[#575B66]"
                            aria-hidden="true"
                          />
                          <input
                            type="text"
                            name="location"
                            placeholder="City or venue"
                            className="h-11 w-full rounded-lg bg-transparent pl-9 pr-3 text-sm text-[#0B0D11] placeholder:text-[#575B66]/70 focus:outline-none"
                          />
                        </label>

                        <button
                          type="submit"
                          className="inline-flex h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-[#E24A22] px-5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C43A16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                        >
                          Find events
                        </button>
                      </div>
                    </form>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-4 text-sm">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[#575B66]">
                        <span className="text-xs font-semibold text-[#0B0D11]">Popular:</span>
                        {["Tech", "Music", "Design", "Business", "Health", "Sports", "Arts"].map(
                          (item) => (
                            <Link
                              key={item}
                              href={`/discover?category=${encodeURIComponent(item)}`}
                              className="whitespace-nowrap text-xs font-medium underline decoration-[#DCDCD5] underline-offset-4 transition-colors hover:text-[#E24A22] hover:decoration-[#E24A22]"
                            >
                              {item}
                            </Link>
                          ),
                        )}
                      </div>

                      <Link
                        href="/register"
                        className="group inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-[#0B0D11] transition-colors hover:text-[#E24A22]"
                      >
                        Host an event
                        <ArrowRight
                          className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>

                    <p className="mt-6 border-t border-[#E4E4DE] pt-4 text-xs text-[#575B66]">
                      Instant seat holds <span aria-hidden="true">·</span> Timezone-accurate schedules{" "}
                      <span aria-hidden="true">·</span> Signed QR venue entry
                    </p>
                  </HeroTextReveal>
                </div>

                <HeroKineticStage
                  liveCount={overview.discoverableTotal}
                  regionCount={Math.max(1, overview.regionCount)}
                  featuredTitle={leadEvent?.title ?? "Regional Innovation & Cultural Season"}
                  featuredRegion={leadEvent?.organizer.region ?? "Multi-city"}
                  featuredSchedule={featuredSchedule}
                  featuredHref={leadEvent ? `/discover/${leadEvent.id}` : "/discover"}
                  featuredItems={heroFeaturedItems}
                />
              </div>
            </div>
          </section>

          <section className="border-y border-[#E4E4DE] bg-white">
            <div className="mx-auto grid w-full max-w-7xl divide-y divide-[#E4E4DE] px-6 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
              <div className="py-7 sm:pr-6">
                <p className="text-xs font-medium text-[#575B66]">Discoverable events</p>
                <p className="mt-1.5 text-3xl font-bold tracking-tight text-[#0B0D11]">
                  <MotionMetricCounter value={overview.discoverableTotal} />
                </p>
              </div>
              <div className="py-7 sm:px-6">
                <p className="text-xs font-medium text-[#575B66]">Verified organizer hubs</p>
                <p className="mt-1.5 text-3xl font-bold tracking-tight text-[#0B0D11]">
                  <MotionMetricCounter value={overview.organizationCount} />
                </p>
              </div>
              <div className="py-7 sm:pr-6 lg:px-6">
                <p className="text-xs font-medium text-[#575B66]">Active cities &amp; regions</p>
                <p className="mt-1.5 text-3xl font-bold tracking-tight text-[#0B0D11]">
                  <MotionMetricCounter value={overview.regionCount} />
                </p>
              </div>
              <div className="py-7 sm:pl-6">
                <p className="text-xs font-medium text-[#575B66]">Tickets issued on ledger</p>
                <p className="mt-1.5 text-3xl font-bold tracking-tight text-[#0B0D11]">
                  <MotionMetricCounter value={overview.ticketCount} suffix="+" />
                </p>
              </div>
            </div>
          </section>

          <section className="mx-auto w-full max-w-7xl px-6 pb-8 pt-16 lg:pt-22">
            <MotionReveal>
              <LandingEventCarousel
                upcomingEvents={overview.upcomingEvents}
                newlyCreatedEvents={overview.newlyCreatedEvents}
              />
            </MotionReveal>
          </section>

          <section id="categories" className="mx-auto w-full max-w-7xl px-6 py-16 lg:py-22">
            <MotionReveal>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono text-xs font-medium tracking-wider text-[#E24A22]">
                    Disciplines
                  </p>
                  <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0B0D11] sm:text-4xl">
                    Explore by category
                  </h2>
                </div>
                <p className="max-w-md text-sm leading-relaxed text-[#575B66]">
                  Filter directly into conferences, live music stages, architectural showcases, and virtual workshops.
                </p>
              </div>
            </MotionReveal>

            <div className="mt-8">
              <LandingCategoryShowcase categoryCounts={overview.categoryCounts} />
            </div>
          </section>

          <section className="mx-auto w-full max-w-7xl px-6 pb-24">
            <MotionReveal>
              <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4DE] pb-5 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono text-xs font-medium tracking-wider text-[#E24A22]">
                    Curated Highlights
                  </p>
                  <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0B0D11] sm:text-4xl">
                    Most popular right now
                  </h2>
                </div>
                <Link
                  href="/discover?sort=popularity"
                  className="group inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-[#0B0D11] transition-colors hover:text-[#E24A22]"
                >
                  View all events
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </MotionReveal>

            {overview.featuredEvents.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-[#E4E4DE] bg-white px-6 py-14 text-center">
                <p className="text-sm text-[#575B66]">
                  Featured events will appear here as organizers publish their schedules.
                </p>
              </div>
            ) : (
              <MotionStaggerGrid className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                {overview.featuredEvents.map((event) => (
                  <MotionStaggerItem key={event.id}>
                    <PublicEventCard event={event} />
                  </MotionStaggerItem>
                ))}
              </MotionStaggerGrid>
            )}
          </section>

          <section className="bg-[#0B0D11] py-20 text-[#F8F8F6] lg:py-28">
            <div className="mx-auto w-full max-w-7xl px-6">
              <MotionReveal>
                <div className="grid gap-8 border-b border-white/10 pb-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
                  <div>
                    <p className="font-mono text-xs tracking-wider text-[#FF8F66]">
                      Built for Operations
                    </p>
                    <h2 className="mt-3 max-w-2xl text-balance font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-[2.65rem] lg:leading-[1.08]">
                      One workflow from seat reservation to gate check-in.
                    </h2>
                  </div>

                  <div className="flex flex-col gap-5 lg:items-end lg:text-right">
                    <p className="max-w-md text-sm leading-relaxed text-white/70">
                      Organizers manage multi-tier capacity, phased releases, live staff check-in gates, and payout settlements without fragmenting tools.
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        href="/register"
                        className="inline-flex h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-[#E24A22] px-5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C43A16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                      >
                        Start organizing
                      </Link>
                      <Link
                        href="/discover"
                        className="inline-flex h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-white/20 px-5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-white/10"
                      >
                        Browse live catalog
                      </Link>
                    </div>
                  </div>
                </div>

                <div className="mt-10">
                  <OperationsInteractiveShowcase />
                </div>

                <div className="mt-12 flex flex-col justify-between gap-6 rounded-2xl border border-white/12 bg-white/[0.03] px-6 py-7 sm:flex-row sm:items-center sm:px-8">
                  <div>
                    <h3 className="font-display text-xl font-bold tracking-tight text-white">
                      Ready to publish your next gathering?
                    </h3>
                    <p className="mt-1.5 text-xs text-white/65 tabular-nums">
                      {overview.organizationCount} verified organizer hubs{" "}
                      <span aria-hidden="true">·</span> {overview.regionCount} cities &amp; timezones{" "}
                      <span aria-hidden="true">·</span>{" "}
                      {overview.ticketCount.toLocaleString("en-US")}+ issued passes
                    </p>
                  </div>
                  <Link
                    href="/register"
                    className="group inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#F8F8F6] px-5 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 hover:bg-[#E24A22] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                  >
                    Create organizer account
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </MotionReveal>
            </div>
          </section>
        </main>

        <PublicFooter />
      </div>
    </PublicMotionProvider>
  );
}

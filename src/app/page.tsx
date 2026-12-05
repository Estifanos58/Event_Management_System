import Link from "next/link";
import {
  KycStatus,
  ModerationBanScope,
  ModerationBanStatus,
  TicketStatus,
} from "@prisma/client";
import {
  ArrowRight,
  ArrowUpRight,
  CreditCard,
  LineChart,
  MapPin,
  QrCode,
  Ticket,
} from "lucide-react";
import { PublicEventCard } from "@/components/public/event-card";
import { EventCoverImage } from "@/components/public/event-cover-image";
import { LandingCategoryShowcase } from "@/components/public/landing-category-showcase";
import { LandingEventCarousel } from "@/components/public/landing-event-carousel";
import {
  HeroParallaxBackdrop,
  LandingHeroCardDeck,
  type HeroDeckItem,
} from "@/components/public/landing-hero-deck";
import { LandingSearchDock } from "@/components/public/landing-search-dock";
import {
  HeroTextReveal,
  MotionCardLift,
  MotionMetricCounter,
  MotionReveal,
  MotionStaggerGrid,
  MotionStaggerItem,
  OperationsInteractiveShowcase,
  PublicMotionProvider,
} from "@/components/public/motion-primitives";
import { PublicFooter } from "@/components/public/public-footer";
import { PublicHeader } from "@/components/public/public-header";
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
import { assignDistinctLandingCovers, isGenericStockCover } from "@/lib/event-cover";

export const dynamic = "force-dynamic";

function formatEventPrice(amount: number | null, currency: string | null) {
  if (amount === null) return "Open entry";
  if (amount <= 0) return "Free entry";

  try {
    return `From ${new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency ?? "ETB",
      maximumFractionDigits: 0,
    }).format(amount)}`;
  } catch {
    return `From ${amount.toFixed(0)} ${currency ?? ""}`.trim();
  }
}

function formatAvailability(event: DiscoveryEventCard) {
  if (event.soldOut) return "Sold out";
  if (event.remainingTickets === null) return "Open registration";
  return `${event.remainingTickets} left`;
}

async function loadLandingOverview() {
  const nonBannedOrgFilter = {
    subjectModerationBans: {
      none: {
        scope: ModerationBanScope.GLOBAL_ORGANIZATION,
        status: ModerationBanStatus.ACTIVE,
      },
    },
  };

  const [
    featuredResult,
    upcomingCatalog,
    newestEventRows,
    categoryGroups,
    verifiedOrganizationCount,
    validTicketCount,
    verifiedOrgRegions,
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
          organization: nonBannedOrgFilter,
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
          organization: nonBannedOrgFilter,
        },
        _count: { _all: true },
      })
      .catch(() => []),
    prisma.organization
      .count({
        where: {
          kycStatus: KycStatus.VERIFIED,
          ...nonBannedOrgFilter,
        },
      })
      .catch(() => 0),
    prisma.ticket
      .count({
        where: {
          status: {
            in: [TicketStatus.VALID, TicketStatus.USED],
          },
        },
      })
      .catch(() => 0),
    prisma.organization
      .findMany({
        where: {
          kycStatus: KycStatus.VERIFIED,
          ...nonBannedOrgFilter,
        },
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

  const distinctRegionCount = new Set(
    verifiedOrgRegions
      .map((entry) => entry.region.trim().toLowerCase())
      .filter((value) => value.length > 0),
  ).size;

  return {
    featuredEvents: (featuredResult?.items ?? []).slice(0, 4),
    upcomingEvents,
    newlyCreatedEvents,
    discoverableTotal: featuredResult?.total ?? upcomingCatalog?.total ?? 0,
    categoryCounts,
    organizationCount: verifiedOrganizationCount,
    ticketCount: validTicketCount,
    regionCount: distinctRegionCount,
  };
}

export default async function HomePage() {
  const overview = await loadLandingOverview();
  const rawSpotlight =
    overview.featuredEvents.length > 0 ? overview.featuredEvents : overview.upcomingEvents;

  const heroBackdropUrl = "/images/hero-banner.jpg";
  const heroDeckEvents = assignDistinctLandingCovers(rawSpotlight.slice(0, 4), [heroBackdropUrl]);

  // Offset spotlight reservations so Spotlight Lead and Secondary cards never mirror the hero backdrop
  const spotlightEvents = assignDistinctLandingCovers(rawSpotlight.slice(0, 3), [
    heroBackdropUrl,
    ...(heroDeckEvents[0]?.coverImageUrl &&
    isGenericStockCover(rawSpotlight[0]?.coverImageUrl)
      ? [heroDeckEvents[0].coverImageUrl]
      : []),
  ]);

  const leadFeatured = spotlightEvents[0];
  const secondaryFeatured = spotlightEvents.slice(1, 3);

  const upcomingCarouselEvents = assignDistinctLandingCovers(overview.upcomingEvents, [
    heroBackdropUrl,
  ]);
  const newestCarouselEvents = assignDistinctLandingCovers(overview.newlyCreatedEvents, [
    heroBackdropUrl,
  ]);

  const heroDeckItems: HeroDeckItem[] = heroDeckEvents.map((item) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    region: item.organizer.region,
    venueLabel:
      item.venueMode === "VIRTUAL"
        ? `Virtual broadcast · ${item.organizer.region}`
        : item.venueName
          ? `${item.venueName} · ${item.organizer.region}`
          : item.organizer.region,
    schedule: formatDateTimeInTimezone(item.startAt, item.timezone),
    priceLabel: formatEventPrice(item.minPrice, item.currency),
    availabilityLabel: formatAvailability(item),
    coverImageUrl: item.coverImageUrl,
    href: `/discover/${item.id}`,
  }));

  const organizerCapabilities = [
    {
      index: "01",
      icon: Ticket,
      title: "Tiered Ticketing",
      detail: "Early-bird waves, VIP allotments, and 10-minute atomic seat holds.",
    },
    {
      index: "02",
      icon: CreditCard,
      title: "Ethiopian & Card Payments",
      detail: "Chapa, Telebirr, CBE Birr, and SantimPay with verified webhooks.",
    },
    {
      index: "03",
      icon: QrCode,
      title: "Signed QR Check-In",
      detail: "Gate-scoped QR validation with offline scan queuing and sync.",
    },
    {
      index: "04",
      icon: LineChart,
      title: "Live Analytics & Payouts",
      detail: "Real-time gate throughput, conversion tracking, and settlement ledgers.",
    },
  ] as const;

  return (
    <PublicMotionProvider>
      <div className="min-h-screen overflow-x-clip bg-[#F8F8F6] text-[#0B0D11]">
        <PublicHeader activePath="home" />

        <main id="main-content">
          {/* 1. IMMERSIVE ARCHITECTURAL HERO */}
          <section className="relative overflow-hidden bg-[#0B0D11] text-[#F8F8F6]">
            <HeroParallaxBackdrop
              imageUrl={heroBackdropUrl}
              alt="Dinkinesh flagship live stage and auditorium"
            />

            <div className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-24 pt-14 sm:px-6 lg:pb-32 lg:pt-24">
              <div className="grid gap-14 lg:grid-cols-[1.06fr_0.94fr] lg:items-center">
                <div>
                  <HeroTextReveal delay={0}>
                    <div className="flex items-center gap-3">
                      <span className="h-[2px] w-9 bg-[#E24A22]" aria-hidden="true" />
                      <p className="font-mono text-xs font-semibold tracking-wider text-[#FF8F66]">
                        Dinkinesh Event Registry
                      </p>
                    </div>
                  </HeroTextReveal>

                  <HeroTextReveal delay={0.07}>
                    <h1 className="mt-6 max-w-2xl text-balance font-display text-[clamp(2.55rem,4.7vw,4.35rem)] font-extrabold leading-[1.03] tracking-tight text-white">
                      Remarkable gatherings, engineered from ticket to gate.
                    </h1>
                  </HeroTextReveal>

                  <HeroTextReveal delay={0.14}>
                    <p className="mt-6 max-w-xl text-base leading-[1.68] text-white/80 sm:text-lg">
                      Discover technical summits, live concerts, design exhibitions, and founder forums across regional hubs—with timezone-true schedules, local mobile checkout, and instant digital passes.
                    </p>
                  </HeroTextReveal>

                  <HeroTextReveal delay={0.21}>
                    <div className="mt-9 flex flex-wrap items-center gap-4">
                      <Link
                        href="/discover"
                        className="group inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#E24A22] px-7 text-sm font-semibold text-white transition-all duration-150 hover:bg-[#C43A16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8F66]"
                      >
                        Explore live events
                        <ArrowRight
                          className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </Link>
                      <Link
                        href="/register"
                        className="group inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/25 bg-white/6 px-6 text-sm font-semibold text-white backdrop-blur-sm transition-colors duration-150 hover:border-white/55 hover:bg-white/14 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        Host an event
                        <ArrowUpRight
                          className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>

                    <div className="mt-12 grid grid-cols-2 gap-x-8 gap-y-6 border-t border-white/15 pt-8 sm:grid-cols-4">
                      <div>
                        <p className="text-xs font-medium text-white/65">Live events</p>
                        <p className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums sm:text-3xl">
                          <MotionMetricCounter value={overview.discoverableTotal} />
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-white/65">Verified organizers</p>
                        <p className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums sm:text-3xl">
                          <MotionMetricCounter value={overview.organizationCount} />
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-white/65">Active regions</p>
                        <p className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums sm:text-3xl">
                          <MotionMetricCounter value={overview.regionCount} />
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-white/65">Active passes</p>
                        <p className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums sm:text-3xl">
                          <MotionMetricCounter value={overview.ticketCount} suffix="+" />
                        </p>
                      </div>
                    </div>
                  </HeroTextReveal>
                </div>

                <LandingHeroCardDeck items={heroDeckItems} />
              </div>
            </div>
          </section>

          {/* 2. PROMINENT FLOATING MULTI-FILTER EVENT SEARCH BAR */}
          <section
            aria-label="Search upcoming events"
            className="relative z-20 mx-auto -mt-12 w-full max-w-7xl px-4 sm:px-6"
          >
            <LandingSearchDock categoryCounts={overview.categoryCounts} />
          </section>

          {/* 3. FEATURED SPOTLIGHT & UPCOMING CAROUSEL */}
          <section className="mx-auto w-full max-w-7xl px-4 pb-12 pt-20 sm:px-6 lg:pt-24">
            {leadFeatured ? (
              <MotionReveal>
                <div className="mb-20">
                  <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4DE] pb-6 sm:flex-row sm:items-end">
                    <div>
                      <p className="font-mono text-xs font-medium tracking-wider text-[#E24A22]">
                        Featured Spotlight
                      </p>
                      <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0B0D11] sm:text-4xl">
                        Most popular gatherings
                      </h2>
                    </div>
                    <Link
                      href="/discover?sort=popularity"
                      className="group inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-[#0B0D11] transition-colors hover:text-[#E24A22]"
                    >
                      View all featured events
                      <ArrowRight
                        className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </Link>
                  </div>

                  <div className="mt-8 grid gap-6 lg:grid-cols-12 lg:items-stretch">
                    <MotionCardLift className="group flex flex-col overflow-hidden rounded-2xl border border-[#DFDFD8] bg-white transition-colors duration-200 hover:border-[#0B0D11]/30 hover:shadow-lg lg:col-span-7">
                      <Link
                        href={`/discover/${leadFeatured.id}`}
                        className="relative block aspect-16/10 overflow-hidden bg-[#0B0D11]"
                      >
                        <EventCoverImage
                          src={leadFeatured.coverImageUrl}
                          category={leadFeatured.category}
                          seedKey={leadFeatured.id}
                          alt={leadFeatured.title}
                          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-linear-to-t from-[#0B0D11]/88 via-[#0B0D11]/25 to-transparent"
                        />
                        <div className="absolute bottom-4 left-6 right-6 flex items-center justify-between text-xs font-mono text-white/95">
                          <span className="capitalize">
                            {leadFeatured.venueMode.toLowerCase()} · {leadFeatured.organizer.region}
                          </span>
                          <span className="tabular-nums text-[#FFB196]">
                            {formatAvailability(leadFeatured)}
                          </span>
                        </div>
                      </Link>

                      <div className="flex flex-1 flex-col p-6 sm:p-8">
                        <p className="text-xs font-medium text-[#575B66]">
                          <span className="font-semibold text-[#E24A22]">
                            {leadFeatured.category ?? "Featured"}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span className="tabular-nums">
                            {formatDateTimeInTimezone(leadFeatured.startAt, leadFeatured.timezone)}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{leadFeatured.organizer.name}</span>
                        </p>

                        <h3 className="mt-3 font-display text-2xl font-extrabold leading-snug tracking-tight text-[#0B0D11] sm:text-[1.85rem]">
                          <Link
                            href={`/discover/${leadFeatured.id}`}
                            className="transition-colors group-hover:text-[#E24A22]"
                          >
                            {leadFeatured.title}
                          </Link>
                        </h3>

                        <p className="mt-3 line-clamp-3 text-base leading-relaxed text-[#575B66]">
                          {leadFeatured.description ??
                            "Full multi-session program, ticket tier availability, and venue guidance."}
                        </p>

                        <div className="mt-auto pt-7">
                          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E4E4DE] pt-5">
                            <div>
                              <p className="flex items-center gap-1.5 text-xs text-[#575B66]">
                                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {leadFeatured.venueName ?? leadFeatured.organizer.region}
                                </span>
                              </p>
                              <span className="mt-1 block font-mono text-lg font-bold text-[#0B0D11] tabular-nums">
                                {formatEventPrice(leadFeatured.minPrice, leadFeatured.currency)}
                              </span>
                            </div>
                            <Link
                              href={`/discover/${leadFeatured.id}`}
                              className="group/btn inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0B0D11] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#E24A22]"
                            >
                              Reserve passes
                              <ArrowUpRight
                                className="h-4 w-4 transition-transform duration-150 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5"
                                aria-hidden="true"
                              />
                            </Link>
                          </div>
                        </div>
                      </div>
                    </MotionCardLift>

                    <div className="flex flex-col gap-6 lg:col-span-5">
                      {secondaryFeatured.length > 0 ? (
                        secondaryFeatured.map((event) => (
                          <PublicEventCard key={event.id} event={event} showDescription />
                        ))
                      ) : (
                        <div className="flex h-full flex-col justify-between rounded-2xl border border-[#DFDFD8] bg-white p-7">
                          <div>
                            <p className="font-mono text-xs text-[#E24A22]">Curated Directory</p>
                            <h3 className="mt-2 font-display text-2xl font-bold text-[#0B0D11]">
                              Discover events by discipline, venue, or date
                            </h3>
                            <p className="mt-3 text-base leading-relaxed text-[#575B66]">
                              Browse open registrations and verified regional hubs across conferences, music nights, and design showcases.
                            </p>
                          </div>
                          <Link
                            href="/discover"
                            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl border border-[#DCDCD5] px-5 text-sm font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11]"
                          >
                            Browse all events
                          </Link>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </MotionReveal>
            ) : (
              <MotionReveal>
                <div className="mb-16 overflow-hidden rounded-2xl border border-[#DFDFD8] bg-white">
                  <div className="grid lg:grid-cols-[1.05fr_0.95fr]">
                    <div className="flex flex-col justify-between p-7 sm:p-10">
                      <div>
                        <p className="font-mono text-xs font-medium tracking-wider text-[#E24A22]">
                          Live Directory
                        </p>
                        <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0B0D11]">
                          Publish the next gathering in your city
                        </h2>
                        <p className="mt-3 max-w-xl text-base leading-relaxed text-[#575B66]">
                          No public events are currently listed in this workspace database. Launch your organizer hub to configure ticket tiers, regional checkouts, and venue gates, or open the discovery directory.
                        </p>
                      </div>
                      <div className="mt-7 flex flex-wrap items-center gap-3">
                        <Link
                          href="/register"
                          className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-[#0B0D11] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#E24A22]"
                        >
                          Publish an event
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <Link
                          href="/discover"
                          className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl border border-[#DCDCD5] px-5 text-sm font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11]"
                        >
                          Open discovery
                        </Link>
                      </div>
                    </div>
                    <div className="relative min-h-64 bg-[#0B0D11]">
                      <EventCoverImage
                        src="/images/tech-summit.jpg"
                        category="Tech"
                        seedKey="empty-directory"
                        alt="Auditorium summit stage"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>
                </div>
              </MotionReveal>
            )}

            <MotionReveal>
              <LandingEventCarousel
                upcomingEvents={upcomingCarouselEvents}
                newlyCreatedEvents={newestCarouselEvents}
              />
            </MotionReveal>
          </section>

          {/* 4. ASYMMETRIC PHOTOGRAPHIC CATEGORY SHOWCASE */}
          <section
            id="categories"
            className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:py-24"
          >
            <MotionReveal>
              <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4DE] pb-6 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono text-xs font-medium tracking-wider text-[#E24A22]">
                    Disciplines
                  </p>
                  <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0B0D11] sm:text-4xl">
                    Explore by category
                  </h2>
                </div>
                <p className="max-w-md text-base leading-relaxed text-[#575B66]">
                  Jump straight into engineering summits, live music stages, architectural expos, wellness clinics, and city athletics.
                </p>
              </div>
            </MotionReveal>

            <div className="mt-8">
              <LandingCategoryShowcase categoryCounts={overview.categoryCounts} />
            </div>
          </section>

          {/* 5. ORGANIZER CAPABILITIES SHOWCASE (TICKETING, PAYMENTS, QR CHECK-IN, ANALYTICS) */}
          <section
            id="organizers"
            className="bg-[#0B0D11] py-20 text-[#F8F8F6] lg:py-28"
          >
            <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
              <MotionReveal>
                <div className="grid gap-8 border-b border-white/12 pb-12 lg:grid-cols-[1.12fr_0.88fr] lg:items-end">
                  <div>
                    <p className="font-mono text-xs tracking-wider text-[#FF8F66]">
                      Built for Organizers
                    </p>
                    <h2 className="mt-3 max-w-2xl text-balance font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-[2.75rem] lg:leading-[1.08]">
                      Ticketing, multi-provider payments, QR gates, and live analytics in one place.
                    </h2>
                  </div>

                  <div className="flex flex-col gap-5 lg:items-end lg:text-right">
                    <p className="max-w-md text-base leading-relaxed text-white/75">
                      Publish multi-tier capacities, accept Chapa, Telebirr, CBE Birr, or SantimPay, scan guests offline at venue doors, and reconcile payouts automatically.
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        href="/register"
                        className="inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-[#E24A22] px-6 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C43A16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8F66]"
                      >
                        Start organizing
                      </Link>
                      <Link
                        href="/discover"
                        className="inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-white/22 px-6 text-sm font-semibold text-white transition-colors duration-150 hover:bg-white/10"
                      >
                        Browse live catalog
                      </Link>
                    </div>
                  </div>
                </div>
              </MotionReveal>

              <MotionStaggerGrid className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {organizerCapabilities.map((item) => {
                  const Icon = item.icon;
                  return (
                    <MotionStaggerItem key={item.index}>
                      <div className="group flex h-full flex-col justify-between rounded-2xl border border-white/12 bg-white/[0.04] p-6 transition-all duration-200 hover:-translate-y-1 hover:border-[#E24A22]/55 hover:bg-white/[0.07]">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-semibold text-[#FF8F66] tabular-nums">
                            {item.index}.
                          </span>
                          <Icon
                            className="h-5 w-5 text-white/80 transition-colors group-hover:text-[#FF8F66]"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="mt-6">
                          <h3 className="font-display text-lg font-bold text-white">
                            {item.title}
                          </h3>
                          <p className="mt-2 text-sm leading-relaxed text-white/70">
                            {item.detail}
                          </p>
                        </div>
                      </div>
                    </MotionStaggerItem>
                  );
                })}
              </MotionStaggerGrid>

              <div className="mt-12">
                <OperationsInteractiveShowcase />
              </div>
            </div>
          </section>

          {/* 6. STRONG FINAL CONVERSION CTA */}
          <section className="bg-[#F8F8F6] py-20 lg:py-24">
            <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
              <MotionReveal>
                <div className="flex flex-col justify-between gap-10 rounded-2xl border border-[#DCDCD5] bg-white p-8 shadow-sm sm:p-12 lg:flex-row lg:items-center lg:p-14">
                  <div className="max-w-2xl">
                    <p className="font-mono text-xs font-semibold tracking-wider text-[#E24A22]">
                      Start with Dinkinesh
                    </p>
                    <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-[#0B0D11] sm:text-4xl">
                      Ready to publish your next event or reserve upcoming passes?
                    </h2>
                    <p className="mt-4 text-base leading-relaxed text-[#575B66] tabular-nums">
                      {overview.organizationCount} verified organizer hubs{" "}
                      <span aria-hidden="true">·</span> {overview.regionCount} active regions{" "}
                      <span aria-hidden="true">·</span>{" "}
                      {overview.ticketCount.toLocaleString("en-US")}+ issued passes
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3.5">
                    <Link
                      href="/register"
                      className="group inline-flex min-h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#0B0D11] px-7 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#E24A22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                    >
                      Create organizer account
                      <ArrowRight
                        className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </Link>
                    <Link
                      href="/discover"
                      className="inline-flex min-h-12 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-[#DCDCD5] bg-[#F8F8F6] px-6 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 hover:border-[#0B0D11] hover:bg-white"
                    >
                      Explore directory
                    </Link>
                  </div>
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

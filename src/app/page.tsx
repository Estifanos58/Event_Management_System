import type { Metadata } from "next";
import Link from "next/link";
import {
  KycStatus,
  ModerationBanScope,
  ModerationBanStatus,
  TicketStatus,
} from "@prisma/client";
import { ArrowRight, ArrowUpRight, MapPin } from "lucide-react";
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
  CtaArchitecturalBackdrop,
  HeroAccentRule,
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
import { JsonLd } from "@/components/seo/json-ld";
import { assignDistinctLandingCovers, isGenericStockCover } from "@/lib/event-cover";
import {
  DEFAULT_SITE_DESCRIPTION,
  DEFAULT_SITE_TITLE,
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    absolute: DEFAULT_SITE_TITLE,
  },
  description: DEFAULT_SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "/",
    title: DEFAULT_SITE_TITLE,
    description: DEFAULT_SITE_DESCRIPTION,
    images: [
      {
        url: "/images/hero-banner.jpg",
        width: 1200,
        height: 630,
        alt: "Dinkinesh flagship live stage and auditorium",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_SITE_TITLE,
    description: DEFAULT_SITE_DESCRIPTION,
    images: ["/images/hero-banner.jpg"],
  },
};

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

function formatVenueSummary(event: DiscoveryEventCard) {
  if (event.venueMode === "VIRTUAL") {
    return `Virtual · ${event.organizer.region}`;
  }
  if (event.venueName) {
    return `${event.venueName} · ${event.organizer.region}`;
  }
  return event.organizer.region;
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

  // Keep Spotlight lead + 3 secondary cards visually distinct from the hero backdrop and each other
  const spotlightEvents = assignDistinctLandingCovers(rawSpotlight.slice(0, 4), [
    heroBackdropUrl,
    ...(heroDeckEvents[0]?.coverImageUrl &&
    isGenericStockCover(rawSpotlight[0]?.coverImageUrl)
      ? [heroDeckEvents[0].coverImageUrl]
      : []),
  ]);

  const leadFeatured = spotlightEvents[0];
  const secondaryFeatured = spotlightEvents.slice(1, 4);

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
    venueLabel: formatVenueSummary(item),
    schedule: formatDateTimeInTimezone(item.startAt, item.timezone),
    priceLabel: formatEventPrice(item.minPrice, item.currency),
    availabilityLabel: formatAvailability(item),
    coverImageUrl: item.coverImageUrl,
    href: `/discover/${item.id}`,
  }));

  const heroMetrics = [
    {
      label: "Live events",
      value: overview.discoverableTotal,
      suffix: "",
      detail: "Open in public catalog",
    },
    {
      label: "Verified organizers",
      value: overview.organizationCount,
      suffix: "",
      detail: "KYC-approved hubs",
    },
    {
      label: "Active regions",
      value: overview.regionCount,
      suffix: "",
      detail: "Timezone-true listings",
    },
    {
      label: "Issued passes",
      value: overview.ticketCount,
      suffix: "+",
      detail: "Signed QR tickets",
    },
  ] as const;

  return (
    <PublicMotionProvider>
      <JsonLd data={[buildOrganizationJsonLd(), buildWebSiteJsonLd()]} />
      <div className="min-h-screen overflow-x-clip bg-[#F8F8F6] text-[#0B0D11]">
        <PublicHeader activePath="home" />

        <main id="main-content">
          {/* 1. IMMERSIVE ARCHITECTURAL HERO */}
          <section className="relative overflow-hidden bg-[#0B0D11] text-[#F8F8F6]">
            <HeroParallaxBackdrop
              imageUrl={heroBackdropUrl}
              alt="Dinkinesh flagship live stage and auditorium"
            />

            <div className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-28 pt-16 sm:px-6 lg:pb-36 lg:pt-24">
              <div className="grid gap-14 lg:grid-cols-[1.06fr_0.94fr] lg:items-center">
                <div>
                  <HeroTextReveal delay={0}>
                    <div className="flex items-center gap-3.5">
                      <HeroAccentRule delay={0.05} />
                      <p className="font-mono text-xs font-semibold tracking-wider text-[#FF8F66]">
                        Dinkinesh Event Registry
                      </p>
                    </div>
                  </HeroTextReveal>

                  <HeroTextReveal delay={0.08}>
                    <h1 className="mt-6 max-w-2xl text-balance font-display text-[clamp(2.65rem,4.9vw,4.5rem)] font-extrabold leading-[1.02] tracking-tight text-white">
                      Remarkable gatherings, engineered from ticket to gate.
                    </h1>
                  </HeroTextReveal>

                  <HeroTextReveal delay={0.16}>
                    <p className="mt-6 max-w-xl text-base leading-[1.7] text-white/82 sm:text-lg">
                      Discover technical summits, live concerts, design exhibitions, and founder forums across regional hubs—with timezone-true schedules, local mobile checkout, and instant digital passes.
                    </p>
                  </HeroTextReveal>

                  <HeroTextReveal delay={0.24}>
                    <div className="mt-9 flex flex-wrap items-center gap-4">
                      <Link
                        href="/discover"
                        className="group inline-flex min-h-13 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#E24A22] px-7 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#C43A16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8F66]"
                      >
                        Explore live events
                        <ArrowRight
                          className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </Link>
                      <Link
                        href="/register"
                        className="group inline-flex min-h-13 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/25 bg-white/6 px-6 text-sm font-semibold text-white backdrop-blur-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-white/55 hover:bg-white/14 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        Host an event
                        <ArrowUpRight
                          className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>
                  </HeroTextReveal>
                </div>

                <LandingHeroCardDeck items={heroDeckItems} />
              </div>

              {/* Full-width Architectural Proof Metrics Strip below Hero Split */}
              <MotionStaggerGrid
                staggerDelay={0.08}
                className="mt-14 grid grid-cols-2 gap-6 border-t border-white/14 pt-8 sm:grid-cols-4 lg:mt-16"
              >
                {heroMetrics.map((metric) => (
                  <MotionStaggerItem key={metric.label}>
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-white/65">{metric.label}</p>
                      <p className="font-mono text-3xl font-bold text-white tabular-nums sm:text-4xl">
                        <MotionMetricCounter value={metric.value} suffix={metric.suffix} />
                      </p>
                      <p className="text-xs text-white/50">{metric.detail}</p>
                    </div>
                  </MotionStaggerItem>
                ))}
              </MotionStaggerGrid>
            </div>
          </section>

          {/* 2. PROMINENT FLOATING MULTI-FILTER EVENT SEARCH BAR */}
          <section
            aria-label="Search upcoming events"
            className="relative z-20 mx-auto -mt-14 w-full max-w-7xl px-4 sm:px-6"
          >
            <LandingSearchDock categoryCounts={overview.categoryCounts} />
          </section>

          {/* 3. FEATURED SPOTLIGHT & UPCOMING CAROUSEL */}
          <section className="mx-auto w-full max-w-7xl px-4 pb-12 pt-20 sm:px-6 lg:pt-28">
            {leadFeatured ? (
              <div className="mb-24">
                <MotionReveal>
                  <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4DE] pb-6 sm:flex-row sm:items-end">
                    <div>
                      <p className="font-mono text-xs font-semibold tracking-wider text-[#E24A22]">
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
                </MotionReveal>

                <div className="mt-8 grid gap-6 lg:grid-cols-12 lg:items-stretch">
                  <MotionReveal delay={0.05} className="lg:col-span-7">
                    <MotionCardLift className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#DFDFD8] bg-white transition-colors duration-200 hover:border-[#0B0D11]/35 hover:shadow-lg">
                      <Link
                        href={`/discover/${leadFeatured.id}`}
                        className="relative block aspect-16/10 overflow-hidden bg-[#0B0D11]"
                      >
                        <EventCoverImage
                          src={leadFeatured.coverImageUrl}
                          category={leadFeatured.category}
                          seedKey={leadFeatured.id}
                          alt={leadFeatured.title}
                          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-linear-to-t from-[#0B0D11]/90 via-[#0B0D11]/25 to-transparent"
                        />
                        <div className="absolute bottom-4 left-6 right-6 flex items-center justify-between text-xs font-mono text-white/95">
                          <span className="capitalize">
                            {leadFeatured.venueMode.toLowerCase()} · {leadFeatured.organizer.region}
                          </span>
                          <span className="font-semibold tabular-nums text-[#FFB196]">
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

                        <h3 className="mt-3 font-display text-2xl font-extrabold leading-snug tracking-tight text-[#0B0D11] sm:text-[1.95rem]">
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
                                <span>{formatVenueSummary(leadFeatured)}</span>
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
                  </MotionReveal>

                  {/* Balanced Compact Horizontal Secondary Spotlight Cards */}
                  <MotionStaggerGrid
                    staggerDelay={0.09}
                    className="flex flex-col gap-5 lg:col-span-5"
                  >
                    {secondaryFeatured.length > 0 ? (
                      secondaryFeatured.map((event) => {
                        const schedule = formatDateTimeInTimezone(event.startAt, event.timezone);
                        const price = formatEventPrice(event.minPrice, event.currency);
                        return (
                          <MotionStaggerItem key={event.id} className="flex-1">
                            <MotionCardLift className="group grid h-full overflow-hidden rounded-2xl border border-[#DFDFD8] bg-white transition-colors duration-200 hover:border-[#0B0D11]/35 hover:shadow-md sm:grid-cols-[172px_1fr]">
                              <Link
                                href={`/discover/${event.id}`}
                                className="relative block aspect-16/10 overflow-hidden bg-[#F1F1EE] sm:aspect-auto sm:h-full"
                              >
                                <EventCoverImage
                                  src={event.coverImageUrl}
                                  category={event.category}
                                  seedKey={event.id}
                                  alt={event.title}
                                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                                />
                                <div
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-0 bg-linear-to-t from-[#0B0D11]/55 via-transparent to-transparent"
                                />
                                <span className="absolute bottom-2.5 left-3 font-mono text-[11px] font-semibold text-white/95 tabular-nums">
                                  {formatAvailability(event)}
                                </span>
                              </Link>

                              <div className="flex flex-col justify-between p-5">
                                <div>
                                  <p className="truncate text-xs font-medium text-[#575B66]">
                                    <span className="font-semibold text-[#E24A22]">
                                      {event.category ?? "Event"}
                                    </span>
                                    <span aria-hidden="true"> · </span>
                                    <span className="tabular-nums">{schedule}</span>
                                  </p>
                                  <h3 className="mt-2 line-clamp-2 font-display text-lg font-bold leading-snug tracking-tight text-[#0B0D11]">
                                    <Link
                                      href={`/discover/${event.id}`}
                                      className="transition-colors group-hover:text-[#E24A22]"
                                    >
                                      {event.title}
                                    </Link>
                                  </h3>
                                  <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs text-[#575B66]">
                                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    <span className="truncate">{formatVenueSummary(event)}</span>
                                  </p>
                                </div>

                                <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#E4E4DE] pt-3">
                                  <span className="font-mono text-sm font-bold text-[#0B0D11] tabular-nums">
                                    {price}
                                  </span>
                                  <Link
                                    href={`/discover/${event.id}`}
                                    aria-label={`View ${event.title}`}
                                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DFDFD8] bg-[#F8F8F6] text-[#0B0D11] transition-colors group-hover:border-[#0B0D11] group-hover:bg-[#0B0D11] group-hover:text-white"
                                  >
                                    <ArrowUpRight
                                      className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                                      aria-hidden="true"
                                    />
                                  </Link>
                                </div>
                              </div>
                            </MotionCardLift>
                          </MotionStaggerItem>
                        );
                      })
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
                  </MotionStaggerGrid>
                </div>
              </div>
            ) : (
              <MotionReveal>
                <div className="mb-16 overflow-hidden rounded-2xl border border-[#DFDFD8] bg-white">
                  <div className="grid lg:grid-cols-[1.08fr_0.92fr]">
                    <div className="flex flex-col justify-between p-8 sm:p-10">
                      <div>
                        <p className="font-mono text-xs font-semibold tracking-wider text-[#E24A22]">
                          Live Directory
                        </p>
                        <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0B0D11]">
                          Publish the next gathering in your city
                        </h2>
                        <p className="mt-3 max-w-xl text-base leading-relaxed text-[#575B66]">
                          No public events are currently listed in this workspace database. Launch your organizer hub to configure ticket tiers, regional checkouts, and venue gates, or open the discovery directory.
                        </p>
                      </div>
                      <div className="mt-8 flex flex-wrap items-center gap-3.5">
                        <Link
                          href="/register"
                          className="group inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-[#0B0D11] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#E24A22]"
                        >
                          Publish an event
                          <ArrowUpRight
                            className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                            aria-hidden="true"
                          />
                        </Link>
                        <Link
                          href="/discover"
                          className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl border border-[#DCDCD5] px-6 text-sm font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11]"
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
            className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:py-28"
          >
            <MotionReveal>
              <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4DE] pb-6 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono text-xs font-semibold tracking-wider text-[#E24A22]">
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

            <div className="mt-9">
              <LandingCategoryShowcase categoryCounts={overview.categoryCounts} />
            </div>
          </section>

          {/* 5. ORGANIZER CAPABILITIES & SYNCHRONIZED OPERATIONS SHOWCASE */}
          <section
            id="organizers"
            className="bg-[#0B0D11] py-20 text-[#F8F8F6] lg:py-28"
          >
            <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
              <MotionReveal>
                <div className="grid gap-8 border-b border-white/12 pb-12 lg:grid-cols-[1.12fr_0.88fr] lg:items-end">
                  <div>
                    <p className="font-mono text-xs font-semibold tracking-wider text-[#FF8F66]">
                      Built for Organizers
                    </p>
                    <h2 className="mt-3 max-w-2xl text-balance font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-[2.85rem] lg:leading-[1.07]">
                      Ticketing, multi-provider payments, QR gates, and live analytics in one place.
                    </h2>
                  </div>

                  <div className="flex flex-col gap-5 lg:items-end lg:text-right">
                    <p className="max-w-md text-base leading-relaxed text-white/75">
                      Publish multi-tier capacities, accept Chapa, Telebirr, CBE Birr, or SantimPay, scan guests offline at venue doors, and reconcile payouts automatically.
                    </p>
                    <div className="flex flex-wrap items-center gap-3.5">
                      <Link
                        href="/register"
                        className="inline-flex min-h-12 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-[#E24A22] px-6 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C43A16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8F66]"
                      >
                        Start organizing
                      </Link>
                      <Link
                        href="/discover"
                        className="inline-flex min-h-12 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-white/22 px-6 text-sm font-semibold text-white transition-colors duration-150 hover:bg-white/10"
                      >
                        Browse live catalog
                      </Link>
                    </div>
                  </div>
                </div>
              </MotionReveal>

              <MotionReveal delay={0.08} className="mt-10">
                <OperationsInteractiveShowcase />
              </MotionReveal>
            </div>
          </section>

          {/* 6. STRONG ARCHITECTURAL FINAL CONVERSION CTA */}
          <section className="bg-[#F8F8F6] py-20 lg:py-28">
            <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
              <MotionReveal>
                <div className="relative overflow-hidden rounded-3xl border border-[#1E2330] bg-[#11141B] p-8 text-white shadow-xl sm:p-12 lg:p-16">
                  <CtaArchitecturalBackdrop />

                  <div className="relative z-10 flex flex-col justify-between gap-10 lg:flex-row lg:items-center">
                    <div className="max-w-2xl">
                      <p className="font-mono text-xs font-semibold tracking-wider text-[#FF8F66]">
                        Start with Dinkinesh
                      </p>
                      <h2 className="mt-3 text-balance font-display text-3xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-4xl lg:text-[2.75rem]">
                        Ready to publish your next event or reserve upcoming passes?
                      </h2>
                      <p className="mt-4 text-base leading-relaxed text-white/72 tabular-nums">
                        {overview.organizationCount} verified organizer hubs{" "}
                        <span aria-hidden="true">·</span> {overview.regionCount} active regions{" "}
                        <span aria-hidden="true">·</span>{" "}
                        {overview.ticketCount.toLocaleString("en-US")}+ issued passes
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <Link
                        href="/register"
                        className="group inline-flex min-h-13 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#E24A22] px-7 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#C43A16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8F66]"
                      >
                        Create organizer account
                        <ArrowRight
                          className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </Link>
                      <Link
                        href="/discover"
                        className="inline-flex min-h-13 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-white/25 bg-white/6 px-6 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:border-white/55 hover:bg-white/14"
                      >
                        Explore directory
                      </Link>
                    </div>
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

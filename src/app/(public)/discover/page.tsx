import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Search, X } from "lucide-react";
import { DiscoverFilterShell } from "@/components/public/discover-filter-drawer";
import { PublicEventCard } from "@/components/public/event-card";
import {
  CategoryMotionRail,
  MotionReveal,
  MotionStaggerGrid,
  MotionStaggerItem,
  type CategoryRailItem,
} from "@/components/public/motion-primitives";
import { JsonLd } from "@/components/seo/json-ld";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { EVENT_CATEGORIES, normalizeEventCategory } from "@/domains/events/categories";
import { getDiscoverySuggestions, listDiscoverableEvents } from "@/domains/discovery/service";
import type { DiscoverySort } from "@/domains/discovery/types";
import { assignDistinctLandingCovers, resolveEventFallbackImage } from "@/lib/event-cover";
import { buildBreadcrumbJsonLd } from "@/lib/seo";

export const dynamic = "force-dynamic";

const SORT_OPTIONS: Array<{ value: DiscoverySort; label: string }> = [
  { value: "relevance", label: "Relevance" },
  { value: "date", label: "Upcoming date" },
  { value: "popularity", label: "Most popular" },
  { value: "rating", label: "Highest rated" },
  { value: "price", label: "Lowest price" },
];

const EVENT_TYPE_OPTIONS = [
  { value: "PHYSICAL", label: "In-person" },
  { value: "VIRTUAL", label: "Virtual" },
  { value: "HYBRID", label: "Hybrid" },
] as const;

const AVAILABILITY_OPTIONS = [
  { value: "AVAILABLE", label: "Available" },
  { value: "SOLD_OUT", label: "Sold out" },
] as const;

const PAGE_SIZE_OPTIONS = ["12", "24", "36", "50"] as const;

type DiscoverPageProps = {
  searchParams: Promise<{
    q?: string;
    category?: string;
    location?: string;
    organizer?: string;
    eventType?: string;
    dateFrom?: string;
    dateTo?: string;
    minPrice?: string;
    maxPrice?: string;
    minRating?: string;
    availability?: string;
    sort?: string;
    page?: string;
    pageSize?: string;
  }>;
};

function normalizeTextParam(value: string | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

function normalizeDateParam(value: string | undefined) {
  const normalized = normalizeTextParam(value);
  if (!normalized) return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(normalized) ? normalized : undefined;
}

function normalizeNumberParam(value: string | undefined) {
  const normalized = normalizeTextParam(value);
  if (!normalized) return undefined;
  return Number.isFinite(Number(normalized)) ? normalized : undefined;
}

function normalizeIntegerParam(value: string | undefined, fallback: string) {
  const normalized = normalizeTextParam(value);
  if (!normalized) return fallback;
  const parsed = Number.parseInt(normalized, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return String(parsed);
}

function normalizeSort(value: string | undefined): DiscoverySort {
  const option = SORT_OPTIONS.find((item) => item.value === value);
  return option?.value ?? "relevance";
}

function normalizeEventType(value: string | undefined) {
  const option = EVENT_TYPE_OPTIONS.find((item) => item.value === value);
  return option?.value;
}

function normalizeAvailability(value: string | undefined) {
  const option = AVAILABILITY_OPTIONS.find((item) => item.value === value);
  return option?.value;
}

function normalizePageSize(value: string | undefined) {
  if (!value) return "12";
  return PAGE_SIZE_OPTIONS.includes(value as (typeof PAGE_SIZE_OPTIONS)[number]) ? value : "12";
}

function buildDiscoverHref(
  params: Record<string, string | undefined>,
  updates: Record<string, string | undefined>,
) {
  const merged = {
    ...params,
    ...updates,
  };
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(merged)) {
    if (!value) continue;
    if (key === "page" && value === "1") continue;
    if (key === "sort" && value === "relevance") continue;
    if (key === "pageSize" && value === "12") continue;
    search.set(key, value);
  }

  const query = search.toString();
  return query.length > 0 ? `/discover?${query}` : "/discover";
}

export async function generateMetadata({
  searchParams,
}: DiscoverPageProps): Promise<Metadata> {
  const params = await searchParams;
  const q = normalizeTextParam(params.q);
  const rawCategory = normalizeTextParam(params.category);
  const category =
    rawCategory && rawCategory.toLowerCase() !== "all"
      ? normalizeEventCategory(rawCategory)
      : undefined;
  const location = normalizeTextParam(params.location);
  const organizer = normalizeTextParam(params.organizer);
  const eventType = normalizeEventType(params.eventType);
  const dateFrom = normalizeDateParam(params.dateFrom);
  const dateTo = normalizeDateParam(params.dateTo);
  const minPrice = normalizeNumberParam(params.minPrice);
  const maxPrice = normalizeNumberParam(params.maxPrice);
  const minRating = normalizeNumberParam(params.minRating);
  const availability = normalizeAvailability(params.availability);
  const sort = normalizeSort(params.sort);
  const page = normalizeIntegerParam(params.page, "1");
  const pageSize = normalizePageSize(params.pageSize);

  const hasNonCanonicalParams = Boolean(
    q ||
      location ||
      organizer ||
      eventType ||
      dateFrom ||
      dateTo ||
      minPrice ||
      maxPrice ||
      minRating ||
      availability ||
      sort !== "relevance" ||
      page !== "1" ||
      pageSize !== "12",
  );

  const canonical = category
    ? `/discover?category=${encodeURIComponent(category)}`
    : "/discover";

  const title = q
    ? `Search "${q}" — Events`
    : category
      ? `${category} Events`
      : "Discover Upcoming Events";

  const description = q
    ? `Browse upcoming events matching "${q}" on Dinkinesh with real-time ticket availability and verified schedules.`
    : category
      ? `Explore curated ${category.toLowerCase()} conferences, gatherings, and live experiences with instant ticket reservations on Dinkinesh.`
      : "Search curated regional conferences, live concerts, design exhibitions, and virtual workshops with real-time availability.";

  const ogImage = resolveEventFallbackImage(category, category ?? "discover");

  return {
    title,
    description,
    alternates: {
      canonical,
    },
    robots: hasNonCanonicalParams
      ? { index: false, follow: true }
      : { index: true, follow: true },
    openGraph: {
      type: "website",
      url: canonical,
      title: `${title} | Dinkinesh`,
      description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | Dinkinesh`,
      description,
      images: [ogImage],
    },
  };
}

export default async function DiscoverPage({ searchParams }: DiscoverPageProps) {
  const params = await searchParams;

  const q = normalizeTextParam(params.q);
  const rawCategory = normalizeTextParam(params.category);
  const category =
    rawCategory && rawCategory.toLowerCase() !== "all"
      ? normalizeEventCategory(rawCategory)
      : undefined;
  const location = normalizeTextParam(params.location);
  const organizer = normalizeTextParam(params.organizer);
  const eventType = normalizeEventType(params.eventType);
  const dateFrom = normalizeDateParam(params.dateFrom);
  const dateTo = normalizeDateParam(params.dateTo);
  const minPrice = normalizeNumberParam(params.minPrice);
  const maxPrice = normalizeNumberParam(params.maxPrice);
  const minRating = normalizeNumberParam(params.minRating);
  const availability = normalizeAvailability(params.availability);
  const sort = normalizeSort(params.sort);
  const page = normalizeIntegerParam(params.page, "1");
  const pageSize = normalizePageSize(params.pageSize);

  const currentParams = {
    q,
    category,
    location,
    organizer,
    eventType,
    dateFrom,
    dateTo,
    minPrice,
    maxPrice,
    minRating,
    availability,
    sort,
    page,
    pageSize,
  };

  const [result, suggestionsResult] = await Promise.all([
    listDiscoverableEvents({
      q,
      category,
      location,
      organizer,
      eventType,
      dateFrom,
      dateTo,
      minPrice,
      maxPrice,
      minRating,
      availability,
      sort,
      page,
      pageSize,
    }).catch(() => null),
    q
      ? getDiscoverySuggestions({
          q,
          limit: "6",
        }).catch(() => ({
          suggestions: [],
          normalizedTerms: [],
        }))
      : Promise.resolve({
          suggestions: [],
          normalizedTerms: [],
        }),
  ]);

  const items = assignDistinctLandingCovers(result?.items ?? []);
  const currentPage = result ? result.page : Number(page);
  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;
  const previousPageHref = buildDiscoverHref(currentParams, {
    page: String(Math.max(1, currentPage - 1)),
  });
  const nextPageHref = buildDiscoverHref(currentParams, {
    page: String(Math.min(totalPages, currentPage + 1)),
  });
  const filterFormKey = JSON.stringify({
    q,
    category,
    location,
    organizer,
    eventType,
    dateFrom,
    dateTo,
    minPrice,
    maxPrice,
    minRating,
    availability,
    sort,
    pageSize,
  });
  const gridKey = `${filterFormKey}:${currentPage}:${items.map((item) => item.id).join(",")}`;

  const activeFilters: Array<{ label: string; clearUpdates: Record<string, string | undefined> }> = [];
  if (q) activeFilters.push({ label: `Query: ${q}`, clearUpdates: { q: undefined, page: "1" } });
  if (category) activeFilters.push({ label: category, clearUpdates: { category: undefined, page: "1" } });
  if (location) activeFilters.push({ label: `Location: ${location}`, clearUpdates: { location: undefined, page: "1" } });
  if (organizer) activeFilters.push({ label: `Host: ${organizer}`, clearUpdates: { organizer: undefined, page: "1" } });
  if (eventType) activeFilters.push({ label: eventType.toLowerCase(), clearUpdates: { eventType: undefined, page: "1" } });
  if (dateFrom) activeFilters.push({ label: `From ${dateFrom}`, clearUpdates: { dateFrom: undefined, page: "1" } });
  if (dateTo) activeFilters.push({ label: `Until ${dateTo}`, clearUpdates: { dateTo: undefined, page: "1" } });
  if (minPrice) activeFilters.push({ label: `Min $${minPrice}`, clearUpdates: { minPrice: undefined, page: "1" } });
  if (maxPrice) activeFilters.push({ label: `Max $${maxPrice}`, clearUpdates: { maxPrice: undefined, page: "1" } });
  if (minRating) activeFilters.push({ label: `Rating ${minRating}+`, clearUpdates: { minRating: undefined, page: "1" } });
  if (availability) activeFilters.push({ label: availability === "AVAILABLE" ? "Available only" : "Sold out", clearUpdates: { availability: undefined, page: "1" } });

  const categoryRailItems: CategoryRailItem[] = [
    {
      label: "All events",
      value: "All",
      href: buildDiscoverHref(currentParams, { category: undefined, page: "1" }),
      active: !category,
    },
    ...EVENT_CATEGORIES.map((option) => ({
      label: option,
      value: option,
      href: buildDiscoverHref(currentParams, { category: option, page: "1" }),
      active: category?.toLowerCase() === option.toLowerCase(),
    })),
  ];

  const inputClassName =
    "mt-1.5 h-10 w-full rounded-lg border border-[#E4E4DE] bg-[#F8F8F6] px-3 text-sm text-[#0B0D11] placeholder:text-[#575B66]/70 transition-colors focus:border-[#0B0D11] focus:bg-white focus:outline-none";

  return (
    <div className="space-y-8">
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Discover", path: "/discover" },
          ...(category
            ? [
                {
                  name: category,
                  path: `/discover?category=${encodeURIComponent(category)}`,
                },
              ]
            : []),
        ])}
      />
      <MotionReveal>
        <section className="relative overflow-hidden rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8">
          <svg
            aria-hidden="true"
            viewBox="0 0 600 220"
            fill="none"
            className="pointer-events-none absolute -right-12 -top-10 h-60 w-[520px] opacity-40"
          >
            <circle
              cx="440"
              cy="90"
              r="78"
              stroke="#E4E4DE"
              strokeWidth="1"
              strokeDasharray="6 6"
            />
            <circle
              cx="440"
              cy="90"
              r="128"
              stroke="#E24A22"
              strokeOpacity="0.22"
              strokeWidth="1"
              strokeDasharray="10 14"
            />
            <circle cx="440" cy="90" r="3" fill="#E24A22" fillOpacity="0.45" />
          </svg>

          <div className="relative z-10 grid gap-6 lg:grid-cols-[1.08fr_0.92fr] lg:items-end">
            <div>
              <p className="font-mono text-xs font-medium tracking-wider text-[#E24A22]">
                Event Directory
              </p>
              <h1 className="mt-2.5 font-display text-3xl font-extrabold tracking-tight text-[#0B0D11] sm:text-4xl">
                {category ? `${category} Events` : "Discover upcoming events"}
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#575B66]">
                Search across curated regional conferences, live stages, design exhibitions, and virtual workshops with real-time availability.
              </p>
            </div>

            <form
              key={`top-${filterFormKey}`}
              method="get"
              action="/discover"
              className="grid gap-2.5 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-2 sm:grid-cols-[1fr_auto_auto]"
            >
              <input type="hidden" name="page" value="1" />
              {category ? <input type="hidden" name="category" value={category} /> : null}
              {location ? <input type="hidden" name="location" value={location} /> : null}
              {organizer ? <input type="hidden" name="organizer" value={organizer} /> : null}
              {eventType ? <input type="hidden" name="eventType" value={eventType} /> : null}
              {dateFrom ? <input type="hidden" name="dateFrom" value={dateFrom} /> : null}
              {dateTo ? <input type="hidden" name="dateTo" value={dateTo} /> : null}
              {minPrice ? <input type="hidden" name="minPrice" value={minPrice} /> : null}
              {maxPrice ? <input type="hidden" name="maxPrice" value={maxPrice} /> : null}
              {minRating ? <input type="hidden" name="minRating" value={minRating} /> : null}
              {availability ? <input type="hidden" name="availability" value={availability} /> : null}
              {pageSize !== "12" ? <input type="hidden" name="pageSize" value={pageSize} /> : null}

              <label className="relative flex items-center">
                <span className="sr-only">Search events</span>
                <Search
                  className="pointer-events-none absolute left-3 h-4 w-4 text-[#575B66]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  name="q"
                  defaultValue={q}
                  placeholder="Search title, venue, or organizer..."
                  className="h-10 w-full rounded-lg bg-white pl-9 pr-3 text-sm text-[#0B0D11] placeholder:text-[#575B66]/75 focus:outline-none focus:ring-2 focus:ring-[#E24A22]/30"
                />
              </label>

              <label className="flex items-center">
                <span className="sr-only">Sort order</span>
                <select
                  name="sort"
                  defaultValue={sort}
                  className="h-10 w-full rounded-lg border border-[#E4E4DE] bg-white px-3 text-sm font-medium text-[#0B0D11] focus:outline-none focus:ring-2 focus:ring-[#E24A22]/30"
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="submit"
                className="inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-[#E24A22] px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C43A16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
              >
                Search
              </button>
            </form>
          </div>

          <div className="relative z-10 mt-7">
            <CategoryMotionRail items={categoryRailItems} layoutIdPrefix="discover-category-rail" />
          </div>
        </section>
      </MotionReveal>

      <section className="grid gap-8 xl:grid-cols-[296px_1fr]">
        <aside className="xl:sticky xl:top-24 xl:self-start">
          <DiscoverFilterShell activeCount={activeFilters.length}>
            <form key={`sidebar-${filterFormKey}`} method="get" action="/discover" className="space-y-4">
              <input type="hidden" name="page" value="1" />

              <label className="block text-xs font-semibold text-[#0B0D11]">
                Keywords
                <input
                  className={inputClassName}
                  name="q"
                  defaultValue={q}
                  placeholder="Keynote, concert, workshop..."
                />
              </label>

              <label className="block text-xs font-semibold text-[#0B0D11]">
                Category
                <select className={inputClassName} name="category" defaultValue={category ?? ""}>
                  <option value="">All categories</option>
                  {EVENT_CATEGORIES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                  {category && !EVENT_CATEGORIES.includes(category as (typeof EVENT_CATEGORIES)[number]) ? (
                    <option value={category}>{category}</option>
                  ) : null}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block text-xs font-semibold text-[#0B0D11]">
                  Location
                  <input
                    className={inputClassName}
                    name="location"
                    defaultValue={location}
                    placeholder="City or venue"
                  />
                </label>

                <label className="block text-xs font-semibold text-[#0B0D11]">
                  Organizer
                  <input
                    className={inputClassName}
                    name="organizer"
                    defaultValue={organizer}
                    placeholder="Host name"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block text-xs font-semibold text-[#0B0D11]">
                  Format
                  <select className={inputClassName} name="eventType" defaultValue={eventType ?? ""}>
                    <option value="">Any format</option>
                    {EVENT_TYPE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[#0B0D11]">
                  Availability
                  <select
                    className={inputClassName}
                    name="availability"
                    defaultValue={availability ?? ""}
                  >
                    <option value="">Any status</option>
                    {AVAILABILITY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block text-xs font-semibold text-[#0B0D11]">
                  Date from
                  <input
                    className={inputClassName}
                    type="date"
                    name="dateFrom"
                    defaultValue={dateFrom}
                  />
                </label>
                <label className="block text-xs font-semibold text-[#0B0D11]">
                  Date to
                  <input
                    className={inputClassName}
                    type="date"
                    name="dateTo"
                    defaultValue={dateTo}
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block text-xs font-semibold text-[#0B0D11]">
                  Min price
                  <input
                    className={inputClassName}
                    type="number"
                    min="0"
                    step="1"
                    name="minPrice"
                    defaultValue={minPrice}
                    placeholder="0"
                  />
                </label>
                <label className="block text-xs font-semibold text-[#0B0D11]">
                  Max price
                  <input
                    className={inputClassName}
                    type="number"
                    min="0"
                    step="1"
                    name="maxPrice"
                    defaultValue={maxPrice}
                    placeholder="Any"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="block text-xs font-semibold text-[#0B0D11]">
                  Rating
                  <select className={inputClassName} name="minRating" defaultValue={minRating ?? ""}>
                    <option value="">Any</option>
                    <option value="1">1+</option>
                    <option value="2">2+</option>
                    <option value="3">3+</option>
                    <option value="4">4+</option>
                    <option value="5">5</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[#0B0D11]">
                  Sort
                  <select className={inputClassName} name="sort" defaultValue={sort}>
                    {SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-[#0B0D11]">
                  Show
                  <select className={inputClassName} name="pageSize" defaultValue={pageSize}>
                    {PAGE_SIZE_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-2 border-t border-[#E4E4DE] pt-4">
                <button
                  type="submit"
                  className="inline-flex h-10 flex-1 items-center justify-center whitespace-nowrap rounded-lg bg-[#0B0D11] px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#E24A22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
                >
                  Apply filters
                </button>
                <Link
                  href="/discover"
                  className="inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-[#E4E4DE] bg-white px-4 text-sm font-medium text-[#575B66] transition-colors hover:border-[#0B0D11] hover:text-[#0B0D11]"
                >
                  Reset
                </Link>
              </div>
            </form>

            {suggestionsResult.suggestions.length > 0 ? (
              <div className="mt-5 border-t border-[#E4E4DE] pt-4">
                <p className="text-xs font-semibold text-[#0B0D11]">Related queries</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {suggestionsResult.suggestions.map((suggestion) => (
                    <Link
                      key={suggestion}
                      href={buildDiscoverHref(currentParams, {
                        q: suggestion,
                        page: "1",
                      })}
                      className="rounded-md border border-[#E4E4DE] bg-[#F8F8F6] px-2.5 py-1 text-xs font-medium text-[#575B66] transition-colors hover:border-[#0B0D11] hover:text-[#0B0D11]"
                    >
                      {suggestion}
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </DiscoverFilterShell>
        </aside>

        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E4DE] pb-4">
            <p className="text-sm text-[#575B66]">
              {result ? (
                <>
                  Showing{" "}
                  <span className="font-mono font-semibold text-[#0B0D11] tabular-nums">
                    {items.length}
                  </span>{" "}
                  of{" "}
                  <span className="font-mono font-semibold text-[#0B0D11] tabular-nums">
                    {result.total}
                  </span>{" "}
                  discoverable events
                </>
              ) : (
                "Discovery results are temporarily unavailable."
              )}
            </p>

            {activeFilters.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                {activeFilters.map((filter) => (
                  <Link
                    key={filter.label}
                    href={buildDiscoverHref(currentParams, filter.clearUpdates)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4DE] bg-white px-2.5 py-1 text-xs font-medium text-[#0B0D11] transition-colors hover:border-[#E24A22] hover:text-[#E24A22]"
                  >
                    <span>{filter.label}</span>
                    <X className="h-3 w-3 opacity-60" aria-hidden="true" />
                  </Link>
                ))}
                <Link
                  href="/discover"
                  className="text-xs font-semibold text-[#E24A22] hover:text-[#C43A16]"
                >
                  Clear all
                </Link>
              </div>
            ) : null}
          </div>

          {!result ? (
            <div className="rounded-2xl border border-[#E4E4DE] bg-white px-6 py-16 text-center">
              <p className="text-sm text-[#575B66]">
                Unable to load discovery events right now. Please try again shortly.
              </p>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-[#E4E4DE] bg-white px-6 py-16 text-center">
              <h2 className="font-display text-lg font-bold text-[#0B0D11]">
                No events match these filters
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#575B66]">
                Try clearing a date window, price cap, or category filter to view more upcoming schedules.
              </p>
              <Link
                href="/discover"
                className="mt-5 inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg bg-[#0B0D11] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#E24A22]"
              >
                Reset all filters
              </Link>
            </div>
          ) : (
            <MotionStaggerGrid key={gridKey} className="grid gap-6 md:grid-cols-2">
              {items.map((item) => (
                <MotionStaggerItem key={item.id}>
                  <PublicEventCard event={item} />
                </MotionStaggerItem>
              ))}
            </MotionStaggerGrid>
          )}

          {result && result.total > result.pageSize ? (
            <div className="rounded-xl border border-[#E4E4DE] bg-white px-5 py-4">
              <PaginationControls
                className="mt-0 w-full"
                summaryClassName="font-mono text-xs text-[#575B66] tabular-nums"
                linkClassName="h-9 rounded-lg border-[#E4E4DE] px-4 font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11] hover:bg-[#F8F8F6]"
                previousHref={previousPageHref}
                nextHref={nextPageHref}
                disablePrevious={result.page <= 1}
                disableNext={result.page >= totalPages}
                summary={`Page ${result.page} of ${totalPages}`}
              />
            </div>
          ) : null}

          <section className="flex flex-col justify-between gap-6 rounded-2xl border border-[#0B0D11]/10 bg-[#0B0D11] p-7 text-white sm:flex-row sm:items-center">
            <div>
              <p className="font-mono text-xs tracking-wider text-[#FF8F66]">
                For Organizers
              </p>
              <h2 className="mt-1.5 font-display text-xl font-bold tracking-tight text-white">
                Publishing a new conference, concert, or workshop?
              </h2>
              <p className="mt-1 text-sm text-white/70">
                Configure multi-tier passes, staff gates, and instant settlements in minutes.
              </p>
            </div>
            <Link
              href="/register"
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#E24A22] px-5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C43A16]"
            >
              Create organizer account
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </section>
        </div>
      </section>
    </div>
  );
}

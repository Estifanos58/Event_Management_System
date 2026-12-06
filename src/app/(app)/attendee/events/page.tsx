import Link from "next/link";
import type { DiscoverySort } from "@/domains/discovery/types";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import { listDiscoverableEvents } from "@/domains/discovery/service";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { Select } from "@/components/ui/select";
import { EVENT_CATEGORIES, normalizeEventCategory } from "@/domains/events/categories";

const FALLBACK_EVENT_COVER = "/images/hero-gathering.jpg";

const SORT_OPTIONS: Array<{ value: DiscoverySort; label: string }> = [
  { value: "relevance", label: "Relevance" },
  { value: "date", label: "Date" },
  { value: "popularity", label: "Popularity" },
  { value: "rating", label: "Rating" },
  { value: "price", label: "Price" },
];

type AttendeeEventsPageProps = {
  searchParams: Promise<{
    q?: string;
    category?: string;
    sort?: string;
    page?: string;
  }>;
};

function toValidSort(rawValue: string | undefined): DiscoverySort {
  if (!rawValue) {
    return "relevance";
  }

  const option = SORT_OPTIONS.find((item) => item.value === rawValue);
  return option?.value ?? "relevance";
}

function buildAttendeeEventsHref(params: {
  q?: string;
  category?: string;
  sort: DiscoverySort;
  page: number;
}) {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.category) search.set("category", params.category);
  if (params.sort !== "relevance") search.set("sort", params.sort);
  if (params.page > 1) search.set("page", String(params.page));

  const query = search.toString();
  return query.length > 0 ? `/attendee/events?${query}` : "/attendee/events";
}

export default async function AttendeeEventsPage({ searchParams }: AttendeeEventsPageProps) {
  const params = await searchParams;
  const q = params.q?.trim() || undefined;
  const rawCategory = params.category?.trim();
  const category =
    rawCategory && rawCategory.toLowerCase() !== "all"
      ? normalizeEventCategory(rawCategory)
      : undefined;
  const sort = toValidSort(params.sort);
  const parsedPage = Number.parseInt(params.page?.trim() || "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? String(parsedPage) : "1";

  const result = await listDiscoverableEvents({
    q,
    category,
    sort,
    page,
    pageSize: "12",
  }).catch(() => null);

  const formKey = JSON.stringify({ q, category, sort });
  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;
  const currentPage = result ? result.page : Number(page);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="border-b border-[#E4E4DE] pb-4">
          <CardTitle>Explore Events</CardTitle>
          <CardDescription>
            Filter published events across Addis Ababa and global venues, then book directly.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <form
            key={formKey}
            className="grid gap-3 md:grid-cols-[1fr_180px_180px_auto]"
            method="get"
          >
            <input type="hidden" name="page" value="1" />
            <label className="text-sm font-medium text-[#0B0D11]">
              Search
              <Input
                className="mt-1"
                name="q"
                defaultValue={q ?? ""}
                placeholder="Search title, organizer, or keyword"
              />
            </label>

            <label className="text-sm font-medium text-[#0B0D11]">
              Category
              <Select className="mt-1" name="category" defaultValue={category ?? ""}>
                <option value="">All categories</option>
                {EVENT_CATEGORIES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </label>

            <label className="text-sm font-medium text-[#0B0D11]">
              Sort
              <Select className="mt-1" name="sort" defaultValue={sort}>
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>

            <div className="flex items-end">
              <Button type="submit" className="w-full md:w-auto">
                Apply
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {!result ? (
        <Card>
          <CardContent className="py-10 text-sm text-[#575B66]">
            Unable to load events right now. Retry in a moment.
          </CardContent>
        </Card>
      ) : result.items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-sm text-[#575B66]">
            No events matched your current query.
          </CardContent>
        </Card>
      ) : (
        <>
          <section className="grid gap-4 lg:grid-cols-2">
            {result.items.map((item) => (
              <article
                key={item.id}
                className="group overflow-hidden rounded-2xl border border-[#E4E4DE] bg-white transition-colors hover:border-[#0B0D11]"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-[#F3F2EE]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.coverImageUrl ?? FALLBACK_EVENT_COVER}
                    alt={item.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                </div>
                <div className="p-5">
                  <p className="font-mono text-[11px] font-medium text-[#575B66]">
                    {item.category ? `${item.category} · ` : ""}
                    {item.venueMode} · {item.organizer.region}
                  </p>
                  <h2 className="mt-1.5 font-display text-lg font-bold text-[#0B0D11]">
                    {item.title}
                  </h2>
                  <p className="mt-1 font-mono text-xs font-medium text-[#E24A22] tabular-nums">
                    {formatDateTimeInTimezone(item.startAt, item.timezone)}
                  </p>
                  <p className="mt-2 line-clamp-2 text-sm text-[#575B66]">
                    {item.description ?? "Explore event schedule, ticket tiers, and venue details."}
                  </p>
                  <p className="mt-3 font-mono text-xs text-[#575B66] tabular-nums">
                    Rating {item.ratingAverage.toFixed(1)} · Popularity {item.popularityScore.toFixed(2)} ·{" "}
                    {item.soldOut ? "Sold out" : "Tickets available"}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <Link
                      href={`/attendee/checkout/${item.id}`}
                      className="inline-flex h-9 items-center rounded-xl bg-[#0B0D11] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E232B] whitespace-nowrap shrink-0"
                    >
                      Checkout
                    </Link>
                    <Link
                      href={`/attendee/events/${item.id}`}
                      className="inline-flex h-9 items-center rounded-xl border border-[#E4E4DE] px-3.5 text-xs font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11] whitespace-nowrap shrink-0"
                    >
                      View details
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </section>

          <Card>
            <CardContent className="py-4">
              <PaginationControls
                className="mt-0"
                summary={`Showing ${result.items.length} of ${result.total} events · Page ${currentPage} of ${totalPages}`}
                previousHref={buildAttendeeEventsHref({
                  q,
                  category,
                  sort,
                  page: Math.max(1, currentPage - 1),
                })}
                nextHref={buildAttendeeEventsHref({
                  q,
                  category,
                  sort,
                  page: Math.min(totalPages, currentPage + 1),
                })}
                disablePrevious={currentPage <= 1}
                disableNext={currentPage >= totalPages}
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

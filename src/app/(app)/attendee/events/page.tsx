import Link from "next/link";
import type { DiscoverySort } from "@/domains/discovery/types";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import { listDiscoverableEvents } from "@/domains/discovery/service";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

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

export default async function AttendeeEventsPage({ searchParams }: AttendeeEventsPageProps) {
  const params = await searchParams;
  const q = params.q?.trim() || undefined;
  const sort = toValidSort(params.sort);
  const page = params.page?.trim() || "1";

  const result = await listDiscoverableEvents({
    q,
    sort,
    page,
    pageSize: "12",
  }).catch(() => null);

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
          <form className="grid gap-3 md:grid-cols-[1fr_180px_auto]" method="get">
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
            <CardContent className="flex items-center justify-between py-4 text-xs font-mono text-[#575B66] tabular-nums">
              <p>
                Showing {result.items.length} of {result.total} events
              </p>
              <p>Page {result.page}</p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

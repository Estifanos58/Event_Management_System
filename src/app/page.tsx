import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  MapPin,
  Search,
  Sparkles,
  Ticket,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { listDiscoverableEvents } from "@/domains/discovery/service";
import { PublicFooter, PublicHeader } from "@/components/layout/public-chrome";

const FALLBACK_EVENT_COVER = "/images/event-hero.png";

export const dynamic = "force-dynamic";

function formatEventSchedule(startAtIso: string) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(startAtIso));
}

function formatEventLocation(input: {
  venueMode: "PHYSICAL" | "VIRTUAL" | "HYBRID";
  venueName: string | null;
  venueAddress: string | null;
  region: string;
}) {
  if (input.venueMode === "VIRTUAL") return `Virtual · ${input.region}`;
  if (input.venueName && input.venueAddress) return `${input.venueName} · ${input.venueAddress}`;
  return input.venueName ?? input.venueAddress ?? input.region;
}

export default async function HomePage() {
  const categories = ["Music", "Technology", "Food & drink", "Arts & culture", "Business", "Wellness"];
  const featuredEvents = await listDiscoverableEvents({ page: "1", pageSize: "3", sort: "popularity" })
    .then((result) => result.items)
    .catch(() => []);

  return (
    <>
      <PublicHeader />
      <main id="main-content" className="page-enter">
      <section className="relative isolate min-h-[610px] overflow-hidden bg-gray-950 text-white sm:min-h-[670px]">
        <Image
          src="/images/event-hero.png"
          alt="A live concert crowd gathered beneath the lights of an outdoor stage"
          fill
          priority
          sizes="100vw"
          className="-z-20 object-cover object-center"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-gray-950/90 via-gray-950/60 to-gray-950/15" />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-gray-950/70 via-transparent to-gray-950/15" />
        <div className="mx-auto flex min-h-[610px] w-full max-w-7xl items-center px-5 py-16 sm:min-h-[670px] sm:px-8 lg:px-12">
          <div className="max-w-3xl page-enter">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold tracking-wide text-white/90 backdrop-blur-md">
              <Sparkles className="size-3.5 text-orange-300" />
              FIND YOUR PEOPLE. FIND YOUR NEXT THING.
            </div>
            <h1 className="max-w-3xl text-5xl font-semibold leading-[1.04] tracking-[-0.045em] sm:text-7xl lg:text-[5.5rem]">
              Make room for
              <span className="block text-orange-300">what moves you.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-white/75 sm:text-lg">
              Find the experiences worth showing up for. From the local gems to the once-in-a-lifetime nights.
            </p>

            <form
              action="/discover"
              method="get"
              className="mt-9 flex max-w-2xl flex-col gap-2 rounded-2xl border border-white/15 bg-white p-2 shadow-2xl shadow-black/20 sm:flex-row sm:items-center"
            >
              <label className="relative flex min-w-0 flex-1 items-center" aria-label="Search events">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 size-5 text-gray-400" />
                <Input
                  type="search"
                  name="q"
                  placeholder="Try “live music near me”"
                  className="h-12 border-0 bg-transparent pl-11 text-gray-900 shadow-none ring-0 placeholder:text-gray-400 focus-visible:ring-0"
                />
              </label>
              <Button type="submit" className="h-12 rounded-xl bg-gray-950 px-5 text-white hover:bg-gray-800">
                Find an event <ArrowRight data-icon="inline-end" />
              </Button>
            </form>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/70">
              <span className="inline-flex items-center gap-2"><Ticket className="size-4 text-orange-300" /> One place for every plan</span>
              <span className="hidden size-1 rounded-full bg-white/40 sm:inline-block" />
              <span>Discover events around you</span>
            </div>
          </div>
        </div>
        <div className="absolute bottom-0 right-[8%] hidden w-64 rounded-t-2xl border border-white/15 bg-white/10 p-4 text-white shadow-2xl backdrop-blur-xl lg:block">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-orange-400/20 text-orange-200"><CalendarDays className="size-5" /></div>
            <div><p className="text-xs text-white/65">Your next great night</p><p className="mt-0.5 text-sm font-semibold">Starts right here</p></div>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-7xl px-5 pb-20 sm:px-8 lg:px-12">
        <section className="py-12 sm:py-14" aria-labelledby="categories-title">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-600">Something for everyone</p>
              <h2 id="categories-title" className="mt-2 text-2xl font-semibold tracking-tight text-gray-950 sm:text-3xl">What are you in the mood for?</h2>
            </div>
            <Link href="/discover" className="group inline-flex items-center gap-2 text-sm font-semibold text-gray-700 transition-colors hover:text-orange-600">
              Explore everything <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
          <div className="mt-6 flex gap-2.5 overflow-x-auto pb-2">
            {categories.map((category) => (
              <Link
                key={category}
                href={`/discover?category=${encodeURIComponent(category)}`}
                className="shrink-0 rounded-full border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 motion-reduce:transform-none"
              >
                {category}
              </Link>
            ))}
          </div>
        </section>

        <section className="pb-14" aria-labelledby="featured-title">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-600">Picked for you</p>
              <h2 id="featured-title" className="mt-2 text-2xl font-semibold tracking-tight text-gray-950 sm:text-3xl">Worth making plans for</h2>
            </div>
            <Link href="/discover" className="group inline-flex items-center gap-2 pb-1 text-sm font-semibold text-gray-700 transition-colors hover:text-orange-600">
              View all <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
          <div className="mt-7 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {featuredEvents.length === 0 ? (
              <Card className="md:col-span-2 xl:col-span-3"><CardContent className="py-12 text-center text-sm text-gray-500">New experiences are on the way. Explore all events to see what is happening near you.</CardContent></Card>
            ) : featuredEvents.map((event) => (
              <Card key={event.id} className="overflow-hidden">
                <Link href={`/discover/${event.id}`} className="block overflow-hidden" aria-label={`View ${event.title}`}>
                  <div className="relative aspect-[16/10] overflow-hidden bg-gray-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={event.coverImageUrl ?? FALLBACK_EVENT_COVER} alt={event.title} className="h-full w-full object-cover transition-transform duration-500 group-hover/card:scale-105" />
                    <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-gray-800 shadow-sm">{event.venueMode === "VIRTUAL" ? "Online" : "In person"}</span>
                  </div>
                </Link>
                <CardContent className="p-5">
                  <p className="flex items-center gap-2 text-xs font-semibold text-orange-700"><CalendarDays className="size-4" />{formatEventSchedule(event.startAt)}</p>
                  <h3 className="mt-3 text-lg font-semibold tracking-tight text-gray-950">{event.title}</h3>
                  <p className="mt-2 line-clamp-2 text-sm leading-6 text-gray-500">{event.description ?? "A memorable experience, brought to you by the people who know it best."}</p>
                  <p className="mt-4 flex items-center gap-2 border-t border-gray-100 pt-4 text-sm text-gray-500"><MapPin className="size-4 shrink-0" />{formatEventLocation({ venueMode: event.venueMode, venueName: event.venueName, venueAddress: event.venueAddress, region: event.organizer.region })}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <section className="grid overflow-hidden rounded-3xl bg-gray-950 text-white md:grid-cols-[1.2fr_0.8fr]">
          <div className="px-6 py-10 sm:px-10 sm:py-12">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-300">Made for organizers</p>
            <h2 className="mt-3 max-w-lg text-3xl font-semibold tracking-tight sm:text-4xl">Your event deserves a full house.</h2>
            <p className="mt-4 max-w-lg text-sm leading-6 text-white/65">Bring your people together. Create an event, reach your audience, and keep every detail in sync.</p>
            <Link href="/register" className="mt-7 inline-flex h-11 items-center gap-2 rounded-xl bg-orange-400 px-5 text-sm font-semibold text-gray-950 transition-colors hover:bg-orange-300">
              Start organizing <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="relative hidden min-h-64 items-center justify-center overflow-hidden border-l border-white/10 md:flex">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(251,146,60,0.26),transparent_65%)]" />
            <div className="relative grid size-36 place-items-center rounded-full border border-white/15 bg-white/[0.06] text-orange-200"><Users className="size-12" /></div>
            <div className="absolute bottom-8 right-8 rounded-xl border border-white/10 bg-white/10 px-4 py-3 text-xs text-white/75 backdrop-blur">Built for moments that matter</div>
          </div>
        </section>
      </div>
      </main>
      <PublicFooter />
    </>
  );
}

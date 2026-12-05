"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight } from "lucide-react";

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

const VISUAL_TRACKS = [
  {
    category: "Tech",
    title: "Engineering & Product Summits",
    detail: "Systems architecture, developer tooling, and hands-on technical workshops.",
    image: "/images/tech-summit.jpg",
    index: "01",
    spanClass: "lg:col-span-7 h-84 sm:h-[390px]",
  },
  {
    category: "Music",
    title: "Live Stages & Cultural Nights",
    detail: "Intimate acoustic rooms, brass ensembles, and open-air weekend festivals.",
    image: "/images/music-stage.jpg",
    index: "02",
    spanClass: "lg:col-span-5 h-84 sm:h-[390px]",
  },
  {
    category: "Design",
    title: "Exhibitions & Studio Critiques",
    detail: "Industrial design showcases, typography forums, and spatial galleries.",
    image: "/images/design-expo.jpg",
    index: "03",
    spanClass: "lg:col-span-5 h-80 sm:h-[350px]",
  },
  {
    category: "Business",
    title: "Founder & Executive Roundtables",
    detail: "Private leadership forums, investor demo days, and growth clinics.",
    image: "/images/business-forum.jpg",
    index: "04",
    spanClass: "lg:col-span-7 h-80 sm:h-[350px]",
  },
] as const;

const EXTRA_DISCIPLINES = [
  {
    category: "Health",
    title: "Wellness & Clinical Retreats",
    detail: "Mindful movement, sleep science, and preventive health clinics.",
    image: "/images/health-wellness.jpg",
    index: "05",
  },
  {
    category: "Sports",
    title: "Endurance & City Athletics",
    detail: "Timed races, track invitationals, and community tournaments.",
    image: "/images/sports-marathon.jpg",
    index: "06",
  },
  {
    category: "Arts",
    title: "Galleries, Film & Sculpture",
    detail: "Curated museum salons, printmaking studios, and stage readings.",
    image: "/images/arts-gallery.jpg",
    index: "07",
  },
] as const;

export function LandingCategoryShowcase({
  categoryCounts,
}: {
  categoryCounts: Record<string, number>;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {VISUAL_TRACKS.map((track, idx) => {
          const count = categoryCounts[track.category] ?? 0;
          return (
            <motion.div
              key={track.category}
              initial={prefersReducedMotion ? undefined : { y: 20, opacity: 0.94 }}
              whileInView={{ y: 0, opacity: 1 }}
              whileHover={prefersReducedMotion ? undefined : { y: -5 }}
              viewport={{ once: true, amount: "some" }}
              transition={{
                duration: 0.48,
                delay: idx * 0.06,
                ease: EASE_OUT_EXPO,
              }}
              className={track.spanClass}
            >
              <Link
                href={`/discover?category=${encodeURIComponent(track.category)}`}
                className="group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#DFDFD8] bg-[#0B0D11] p-7 text-white transition-colors duration-200 hover:border-[#E24A22]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={track.image}
                  alt={track.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-linear-to-t from-[#0B0D11]/95 via-[#0B0D11]/45 to-[#0B0D11]/20 transition-opacity duration-300 group-hover:opacity-95"
                />

                <div className="relative z-10 flex items-center justify-between text-xs font-mono text-white/85">
                  <span>{track.index}.</span>
                  <span className="tabular-nums text-white/95">
                    {count > 0 ? `${count} listed` : "Explore track"}
                  </span>
                </div>

                <div className="relative z-10 max-w-lg space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold tracking-wide text-[#FF8F66]">
                      {track.category}
                    </span>
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10 backdrop-blur-sm transition-colors duration-200 group-hover:border-[#E24A22] group-hover:bg-[#E24A22]">
                      <ArrowUpRight
                        className="h-4 w-4 text-white transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                  <h3 className="font-display text-2xl font-bold leading-snug text-white sm:text-[1.7rem]">
                    {track.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-white/80 sm:text-[15px]">
                    {track.detail}
                  </p>
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {EXTRA_DISCIPLINES.map((discipline, idx) => {
          const count = categoryCounts[discipline.category] ?? 0;
          return (
            <motion.div
              key={discipline.category}
              initial={prefersReducedMotion ? undefined : { y: 18, opacity: 0.94 }}
              whileInView={{ y: 0, opacity: 1 }}
              whileHover={prefersReducedMotion ? undefined : { y: -4 }}
              viewport={{ once: true, amount: "some" }}
              transition={{
                duration: 0.45,
                delay: idx * 0.06,
                ease: EASE_OUT_EXPO,
              }}
            >
              <Link
                href={`/discover?category=${encodeURIComponent(discipline.category)}`}
                className="group relative flex h-64 flex-col justify-between overflow-hidden rounded-2xl border border-[#DFDFD8] bg-[#0B0D11] p-6 text-white transition-colors duration-200 hover:border-[#E24A22]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={discipline.image}
                  alt={discipline.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-linear-to-t from-[#0B0D11]/95 via-[#0B0D11]/48 to-[#0B0D11]/20"
                />

                <div className="relative z-10 flex items-center justify-between text-xs font-mono text-white/85">
                  <span>{discipline.index}.</span>
                  <span className="tabular-nums text-white/95">
                    {count > 0 ? `${count} listed` : "Explore"}
                  </span>
                </div>

                <div className="relative z-10 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#FF8F66]">
                      {discipline.category}
                    </span>
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-white/10 backdrop-blur-sm transition-colors duration-200 group-hover:border-[#E24A22] group-hover:bg-[#E24A22]">
                      <ArrowUpRight
                        className="h-4 w-4 text-white transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold leading-snug text-white">
                    {discipline.title}
                  </h3>
                  <p className="line-clamp-2 text-sm text-white/80">
                    {discipline.detail}
                  </p>
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E4E4DE] pt-5">
        <p className="text-sm text-[#575B66]">
          Seven active event disciplines across physical convention halls, intimate rooms, and virtual stages.
        </p>

        <Link
          href="/discover"
          className="group inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-[#E24A22] transition-colors hover:text-[#C43A16]"
        >
          Browse complete directory
          <ArrowUpRight
            className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden="true"
          />
        </Link>
      </div>
    </div>
  );
}

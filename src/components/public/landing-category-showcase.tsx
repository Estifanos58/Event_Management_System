"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight } from "lucide-react";

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

const VISUAL_TRACKS = [
  {
    category: "Tech",
    title: "Engineering & Product Summits",
    detail: "Systems architecture, developer tooling, and hands-on technical workshops.",
    image: "/images/tech-summit.jpg",
    index: "01",
    spanClass: "lg:col-span-7 h-80 sm:h-[340px]",
  },
  {
    category: "Music",
    title: "Live Stages & Cultural Nights",
    detail: "Intimate acoustic rooms, ensembles, and open-air weekend festivals.",
    image: "/images/music-stage.jpg",
    index: "02",
    spanClass: "lg:col-span-5 h-80 sm:h-[340px]",
  },
  {
    category: "Design",
    title: "Exhibitions & Studio Critiques",
    detail: "Industrial design showcases, typography forums, and spatial galleries.",
    image: "/images/design-expo.jpg",
    index: "03",
    spanClass: "lg:col-span-5 h-72 sm:h-[310px]",
  },
  {
    category: "Business",
    title: "Founder & Executive Roundtables",
    detail: "Private leadership forums, investor demo days, and growth clinics.",
    image: "/images/business-forum.jpg",
    index: "04",
    spanClass: "lg:col-span-7 h-72 sm:h-[310px]",
  },
] as const;

const EXTRA_DISCIPLINES = ["Health", "Sports", "Arts"] as const;

export function LandingCategoryShowcase({
  categoryCounts,
}: {
  categoryCounts: Record<string, number>;
}) {
  return (
    <div className="space-y-8">
      <div className="grid gap-5 lg:grid-cols-12">
        {VISUAL_TRACKS.map((track, idx) => {
          const count = categoryCounts[track.category] ?? 0;
          return (
            <motion.div
              key={track.category}
              initial={{ y: 18 }}
              whileInView={{ y: 0 }}
              whileHover={{ y: -4 }}
              viewport={{ once: true, amount: "some" }}
              transition={{
                duration: 0.46,
                delay: idx * 0.05,
                ease: EASE_OUT_EXPO,
              }}
              className={track.spanClass}
            >
              <Link
                href={`/discover?category=${encodeURIComponent(track.category)}`}
                className="group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#E4E4DE] bg-[#0B0D11] p-6 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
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
                  className="absolute inset-0 bg-linear-to-t from-[#0B0D11]/92 via-[#0B0D11]/40 to-[#0B0D11]/20 transition-opacity duration-300 group-hover:opacity-95"
                />

                <div className="relative z-10 flex items-center justify-between text-xs font-mono text-white/80">
                  <span>{track.index}.</span>
                  <span className="tabular-nums text-white/90">
                    {count > 0 ? `${count} listed` : "Explore track"}
                  </span>
                </div>

                <div className="relative z-10 max-w-md space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#FF8F66]">
                      {track.category}
                    </span>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 backdrop-blur-sm transition-colors duration-200 group-hover:border-[#E24A22] group-hover:bg-[#E24A22]">
                      <ArrowUpRight
                        className="h-4 w-4 text-white transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold leading-snug text-white sm:text-2xl">
                    {track.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-white/75">
                    {track.detail}
                  </p>
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E4E4DE] pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-xs font-semibold text-[#575B66]">
            More disciplines
          </span>
          {EXTRA_DISCIPLINES.map((category) => {
            const count = categoryCounts[category] ?? 0;
            return (
              <Link
                key={category}
                href={`/discover?category=${encodeURIComponent(category)}`}
                className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-[#E4E4DE] bg-white px-3.5 text-sm font-medium text-[#0B0D11] transition-colors duration-150 hover:border-[#0B0D11] hover:bg-[#0B0D11] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
              >
                <span>{category}</span>
                {count > 0 ? (
                  <span className="font-mono text-xs opacity-65 tabular-nums">{count}</span>
                ) : null}
              </Link>
            );
          })}
        </div>

        <Link
          href="/discover"
          className="group inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-[#E24A22] transition-colors hover:text-[#C43A16]"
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

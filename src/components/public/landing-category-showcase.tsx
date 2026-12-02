"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight } from "lucide-react";

const VISUAL_TRACKS = [
  {
    category: "Tech",
    title: "Engineering & Product Summits",
    detail: "Systems architecture, developer tooling, and hands-on workshops.",
    image: "/images/tech-summit.jpg",
    index: "01",
  },
  {
    category: "Music",
    title: "Live Stages & Cultural Nights",
    detail: "Intimate acoustic venues, brass ensembles, and late-night festivals.",
    image: "/images/music-stage.jpg",
    index: "02",
  },
  {
    category: "Design",
    title: "Exhibitions & Studio Critiques",
    detail: "Industrial design showcases, typography forums, and spatial galleries.",
    image: "/images/design-expo.jpg",
    index: "03",
  },
  {
    category: "Business",
    title: "Founder & Executive Roundtables",
    detail: "Private leadership forums, investor demo days, and growth clinics.",
    image: "/images/business-forum.jpg",
    index: "04",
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
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {VISUAL_TRACKS.map((track, idx) => {
          const count = categoryCounts[track.category] ?? 0;
          return (
            <motion.div
              key={track.category}
              initial={{ opacity: 0.9, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={{
                duration: 0.36,
                delay: idx * 0.05,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <Link
                href={`/discover?category=${encodeURIComponent(track.category)}`}
                className="group relative flex h-80 flex-col justify-between overflow-hidden rounded-xl border border-[#E6E3DC] bg-[#0F1419] p-5 text-white transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={track.image}
                  alt={track.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-linear-to-t from-[#0F1419]/92 via-[#0F1419]/45 to-[#0F1419]/25 transition-opacity duration-200 group-hover:opacity-90"
                />

                <div className="relative z-10 flex items-center justify-between text-xs font-mono text-white/80">
                  <span>{track.index}</span>
                  <span className="tabular-nums">
                    {count > 0 ? `${count} listed` : "Explore"}
                  </span>
                </div>

                <div className="relative z-10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#FDBA74]">
                      {track.category}
                    </span>
                    <ArrowUpRight
                      className="h-4 w-4 text-white/80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="font-display text-lg font-bold leading-snug text-white">
                    {track.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-white/75">
                    {track.detail}
                  </p>
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E6E3DC] pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#5C636E]">
            More disciplines
          </span>
          {EXTRA_DISCIPLINES.map((category) => {
            const count = categoryCounts[category] ?? 0;
            return (
              <Link
                key={category}
                href={`/discover?category=${encodeURIComponent(category)}`}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E6E3DC] bg-white px-3.5 text-sm font-medium text-[#0F1419] transition-colors duration-150 hover:border-[#0F1419] hover:bg-[#0F1419] hover:text-white"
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
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#D94E28] transition-colors hover:text-[#B83D1C]"
        >
          Browse complete directory <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Calendar, MapPin, Search, Tag, X } from "lucide-react";
import { EVENT_CATEGORIES } from "@/domains/events/categories";

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function LandingSearchDock({
  categoryCounts = {},
}: {
  categoryCounts?: Record<string, number>;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [keyword, setKeyword] = useState("");
  const [location, setLocation] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [isFocused, setIsFocused] = useState(false);

  const hasFilters = Boolean(keyword || location || dateFrom || selectedCategory);

  function handleReset() {
    setKeyword("");
    setLocation("");
    setDateFrom("");
    setSelectedCategory("");
  }

  return (
    <motion.div
      initial={prefersReducedMotion ? undefined : { y: 18, opacity: 0.94 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.55, delay: 0.14, ease: EASE_OUT_EXPO }}
      onFocusCapture={() => setIsFocused(true)}
      onBlurCapture={() => setIsFocused(false)}
      className={`rounded-2xl border bg-white p-4 shadow-xl transition-colors duration-200 sm:p-6 ${
        isFocused ? "border-[#0B0D11]/35" : "border-[#DCDCD5]"
      }`}
    >
      <form
        action="/discover"
        method="get"
        className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-[1.35fr_0.95fr_0.85fr_0.9fr_auto]"
      >
        <div className="relative flex flex-col justify-center rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] px-3.5 py-2 transition-colors focus-within:border-[#0B0D11] focus-within:bg-white">
          <span className="text-[11px] font-semibold tracking-wide text-[#575B66]">
            Keyword
          </span>
          <div className="mt-0.5 flex items-center gap-2">
            <Search className="h-4 w-4 shrink-0 text-[#575B66]" aria-hidden="true" />
            <input
              type="text"
              name="q"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Summit, concert, workshop..."
              aria-label="Keyword"
              className="h-8 w-full bg-transparent text-sm font-medium text-[#0B0D11] placeholder:text-[#575B66]/70 focus:outline-none"
            />
            {keyword ? (
              <button
                type="button"
                onClick={() => setKeyword("")}
                aria-label="Clear keyword"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#575B66] transition-colors hover:bg-[#E4E4DE] hover:text-[#0B0D11]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="relative flex flex-col justify-center rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] px-3.5 py-2 transition-colors focus-within:border-[#0B0D11] focus-within:bg-white">
          <span className="text-[11px] font-semibold tracking-wide text-[#575B66]">
            Location
          </span>
          <div className="mt-0.5 flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-[#575B66]" aria-hidden="true" />
            <input
              type="text"
              name="location"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="City, hub, or venue"
              aria-label="Location"
              className="h-8 w-full bg-transparent text-sm font-medium text-[#0B0D11] placeholder:text-[#575B66]/70 focus:outline-none"
            />
            {location ? (
              <button
                type="button"
                onClick={() => setLocation("")}
                aria-label="Clear location"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#575B66] transition-colors hover:bg-[#E4E4DE] hover:text-[#0B0D11]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="relative flex flex-col justify-center rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] px-3.5 py-2 transition-colors focus-within:border-[#0B0D11] focus-within:bg-white">
          <span className="text-[11px] font-semibold tracking-wide text-[#575B66]">
            Starting from
          </span>
          <div className="mt-0.5 flex items-center gap-2">
            <Calendar className="h-4 w-4 shrink-0 text-[#575B66]" aria-hidden="true" />
            <input
              type="date"
              name="dateFrom"
              value={dateFrom}
              onChange={(event) => setDateFrom(event.target.value)}
              aria-label="Date from"
              className="h-8 w-full bg-transparent text-sm font-medium text-[#0B0D11] focus:outline-none"
            />
          </div>
        </div>

        <div className="relative flex flex-col justify-center rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] px-3.5 py-2 transition-colors focus-within:border-[#0B0D11] focus-within:bg-white">
          <span className="text-[11px] font-semibold tracking-wide text-[#575B66]">
            Category
          </span>
          <div className="mt-0.5 flex items-center gap-2">
            <Tag className="h-4 w-4 shrink-0 text-[#575B66]" aria-hidden="true" />
            <select
              name="category"
              value={selectedCategory}
              onChange={(event) => setSelectedCategory(event.target.value)}
              aria-label="Category"
              className="h-8 w-full bg-transparent text-sm font-medium text-[#0B0D11] focus:outline-none"
            >
              <option value="">All categories</option>
              {EVENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>
        </div>

        <motion.button
          type="submit"
          whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
          className="group inline-flex min-h-14 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#E24A22] px-7 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C43A16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] md:col-span-2 lg:col-span-1"
        >
          <span>Find events</span>
          <ArrowRight
            className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </motion.button>
      </form>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4DE] pt-4">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick category filter selector">
          <span className="mr-1.5 text-xs font-semibold text-[#0B0D11]">
            Category filter:
          </span>
          <button
            type="button"
            onClick={() => setSelectedCategory("")}
            aria-pressed={selectedCategory === ""}
            className={`relative inline-flex h-8 cursor-pointer items-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
              selectedCategory === "" ? "text-white" : "text-[#575B66] hover:text-[#0B0D11]"
            }`}
          >
            {selectedCategory === "" ? (
              <motion.span
                layoutId="landing-search-cat-pill"
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 400, damping: 32 }
                }
                aria-hidden="true"
                className="absolute inset-0 rounded-lg bg-[#0B0D11]"
              />
            ) : null}
            <span className="relative z-10">All</span>
          </button>

          {EVENT_CATEGORIES.map((category) => {
            const isSelected = selectedCategory === category;
            const count = categoryCounts[category] ?? 0;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(isSelected ? "" : category)}
                aria-pressed={isSelected}
                className={`relative inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
                  isSelected ? "text-white" : "text-[#575B66] hover:text-[#0B0D11]"
                }`}
              >
                {isSelected ? (
                  <motion.span
                    layoutId="landing-search-cat-pill"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 400, damping: 32 }
                    }
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-[#0B0D11]"
                  />
                ) : null}
                <span className="relative z-10">{category}</span>
                {count > 0 ? (
                  <span
                    className={`relative z-10 font-mono text-[11px] tabular-nums ${
                      isSelected ? "text-[#FF8F66]" : "text-[#575B66]/70"
                    }`}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-4 text-xs">
          {hasFilters ? (
            <button
              type="button"
              onClick={handleReset}
              className="cursor-pointer font-semibold text-[#575B66] underline decoration-[#DCDCD5] underline-offset-4 transition-colors hover:text-[#0B0D11]"
            >
              Reset fields
            </button>
          ) : null}

          <Link
            href={
              selectedCategory
                ? `/discover?category=${encodeURIComponent(selectedCategory)}`
                : "/discover"
            }
            className="group inline-flex items-center gap-1 whitespace-nowrap font-semibold text-[#E24A22] transition-colors hover:text-[#C43A16]"
          >
            <span>
              {selectedCategory ? `Browse ${selectedCategory}` : "Browse all events"}
            </span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </motion.div>
  );
}

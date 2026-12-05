"use client";

import { useState } from "react";
import { resolveEventFallbackImage } from "@/lib/event-cover";

export { resolveEventFallbackImage } from "@/lib/event-cover";

type EventCoverImageProps = {
  src?: string | null;
  category?: string | null;
  seedKey?: string | number | null;
  alt: string;
  className?: string;
};

export function EventCoverImage({
  src,
  category,
  seedKey,
  alt,
  className = "h-full w-full object-cover",
}: EventCoverImageProps) {
  const fallbackUrl = resolveEventFallbackImage(category, seedKey);
  const initialSrc = src && !src.includes("images.unsplash.com") ? src : fallbackUrl;

  const [fallbackForSrc, setFallbackForSrc] = useState<string | null>(null);
  const [svgForSrc, setSvgForSrc] = useState<string | null>(null);

  const svgFallback = svgForSrc === initialSrc;
  const currentSrc = fallbackForSrc === initialSrc ? fallbackUrl : initialSrc;

  if (svgFallback) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="flex h-full w-full items-end bg-linear-to-br from-[#1C232B] via-[#2B2623] to-[#D94E28]/60 p-5"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 240 120"
          className="h-full w-full opacity-25"
          fill="none"
        >
          <circle cx="190" cy="30" r="56" stroke="#FAF9F6" strokeWidth="1" />
          <circle cx="190" cy="30" r="88" stroke="#FAF9F6" strokeWidth="0.75" strokeDasharray="4 4" />
          <path d="M0 95 L80 45 L155 88 L240 28" stroke="#FAF9F6" strokeWidth="1.2" />
        </svg>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={currentSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (currentSrc !== fallbackUrl) {
          setFallbackForSrc(initialSrc);
          return;
        }
        setSvgForSrc(initialSrc);
      }}
      className={className}
    />
  );
}

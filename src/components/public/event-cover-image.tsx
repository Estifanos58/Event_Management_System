"use client";

import { useState } from "react";

const CATEGORY_FALLBACK_IMAGE: Record<string, string> = {
  tech: "/images/tech-summit.jpg",
  music: "/images/music-stage.jpg",
  design: "/images/design-expo.jpg",
  arts: "/images/design-expo.jpg",
  business: "/images/business-forum.jpg",
  health: "/images/hero-gathering.jpg",
  sports: "/images/hero-gathering.jpg",
};

export function resolveEventFallbackImage(category?: string | null): string {
  const key = category?.trim().toLowerCase() ?? "";
  return CATEGORY_FALLBACK_IMAGE[key] ?? "/images/hero-gathering.jpg";
}

type EventCoverImageProps = {
  src?: string | null;
  category?: string | null;
  alt: string;
  className?: string;
};

export function EventCoverImage({
  src,
  category,
  alt,
  className = "h-full w-full object-cover",
}: EventCoverImageProps) {
  const fallbackUrl = resolveEventFallbackImage(category);
  const initialSrc = src && !src.includes("images.unsplash.com") ? src : fallbackUrl;
  const [currentSrc, setCurrentSrc] = useState(initialSrc);
  const [svgFallback, setSvgFallback] = useState(false);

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
          setCurrentSrc(fallbackUrl);
          return;
        }
        setSvgFallback(true);
      }}
      className={className}
    />
  );
}

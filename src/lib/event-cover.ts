export const ALL_EVENT_COVER_IMAGES = [
  "/images/tech-summit.jpg",
  "/images/music-stage.jpg",
  "/images/design-expo.jpg",
  "/images/business-forum.jpg",
  "/images/health-wellness.jpg",
  "/images/sports-marathon.jpg",
  "/images/arts-gallery.jpg",
  "/images/tech-workshop.jpg",
  "/images/music-acoustic.jpg",
  "/images/hero-gathering.jpg",
  "/images/hero-banner.jpg",
] as const;

export const SHARED_STOCK_COVER_IMAGES = new Set<string>(ALL_EVENT_COVER_IMAGES);

export const CATEGORY_IMAGE_POOLS: Record<string, readonly string[]> = {
  tech: ["/images/tech-summit.jpg", "/images/tech-workshop.jpg", "/images/hero-banner.jpg"],
  music: ["/images/music-stage.jpg", "/images/music-acoustic.jpg", "/images/hero-gathering.jpg"],
  design: ["/images/design-expo.jpg", "/images/arts-gallery.jpg", "/images/hero-gathering.jpg"],
  arts: ["/images/arts-gallery.jpg", "/images/design-expo.jpg", "/images/music-acoustic.jpg"],
  business: ["/images/business-forum.jpg", "/images/tech-workshop.jpg", "/images/hero-gathering.jpg"],
  health: ["/images/health-wellness.jpg", "/images/hero-gathering.jpg", "/images/arts-gallery.jpg"],
  sports: ["/images/sports-marathon.jpg", "/images/hero-gathering.jpg", "/images/music-stage.jpg"],
};

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let idx = 0; idx < input.length; idx += 1) {
    hash ^= input.charCodeAt(idx);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function isGenericStockCover(url?: string | null): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes("images.unsplash.com")) {
    return true;
  }
  return SHARED_STOCK_COVER_IMAGES.has(trimmed);
}

export function resolveEventFallbackImage(
  category?: string | null,
  seedKey?: string | number | null,
): string {
  const key = category?.trim().toLowerCase() ?? "";
  const pool = CATEGORY_IMAGE_POOLS[key] ?? ALL_EVENT_COVER_IMAGES;

  if (seedKey === undefined || seedKey === null || seedKey === "") {
    return pool[0] ?? "/images/hero-gathering.jpg";
  }

  const index =
    typeof seedKey === "number"
      ? Math.abs(seedKey) % pool.length
      : hashSeed(String(seedKey)) % pool.length;

  return pool[index] ?? pool[0] ?? "/images/hero-gathering.jpg";
}

type CoverCandidate = {
  id: string;
  category?: string | null;
  coverImageUrl?: string | null;
  galleryImages?: string[] | null;
};

/**
 * Assigns visually distinct cover image URLs across a list of events while
 * preserving organizer-uploaded custom covers. When events share the same
 * category stock photo or lack a cover image, it rotates cleanly through
 * gallery images, category pools, and curated photography so adjacent cards
 * never repeatedly show the exact same photograph.
 */
export function assignDistinctLandingCovers<T extends CoverCandidate>(
  events: readonly T[],
  reservedUrls: Iterable<string> = [],
): T[] {
  const usedInSection = new Set<string>(reservedUrls);

  return events.map((event, idx) => {
    const rawCover = event.coverImageUrl?.trim() ?? "";
    const hasCustomCover = Boolean(rawCover) && !isGenericStockCover(rawCover);

    if (hasCustomCover && !usedInSection.has(rawCover)) {
      usedInSection.add(rawCover);
      return event;
    }

    const categoryKey = event.category?.trim().toLowerCase() ?? "";
    const categoryPool = CATEGORY_IMAGE_POOLS[categoryKey] ?? [];
    const galleryCandidates = (event.galleryImages ?? []).filter(
      (item) => typeof item === "string" && item.trim().length > 0 && !item.includes("images.unsplash.com"),
    );

    const startOffset = hashSeed(event.id || String(idx)) % ALL_EVENT_COVER_IMAGES.length;
    const rotatedGlobalPool = [
      ...ALL_EVENT_COVER_IMAGES.slice(startOffset),
      ...ALL_EVENT_COVER_IMAGES.slice(0, startOffset),
    ];

    const preferredOrder = [
      ...(rawCover && !rawCover.includes("images.unsplash.com") ? [rawCover] : []),
      ...galleryCandidates,
      ...categoryPool,
      ...rotatedGlobalPool,
    ];

    const uniqueCandidate = preferredOrder.find((url) => !usedInSection.has(url));
    const chosenCover =
      uniqueCandidate ??
      resolveEventFallbackImage(event.category, `${event.id}-${idx}`) ??
      ALL_EVENT_COVER_IMAGES[(startOffset + idx) % ALL_EVENT_COVER_IMAGES.length];

    usedInSection.add(chosenCover);

    if (chosenCover === event.coverImageUrl) {
      return event;
    }

    return {
      ...event,
      coverImageUrl: chosenCover,
    };
  });
}

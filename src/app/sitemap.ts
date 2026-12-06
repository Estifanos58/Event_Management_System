import type { MetadataRoute } from "next";
import {
  EventStatus,
  EventVisibility,
  ModerationBanScope,
  ModerationBanStatus,
} from "@prisma/client";
import { prisma } from "@/core/db/prisma";
import { EVENT_CATEGORIES } from "@/domains/events/categories";
import { absoluteUrl, resolveSeoImageUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: absoluteUrl("/"),
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: absoluteUrl("/discover"),
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: absoluteUrl("/about"),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: absoluteUrl("/contact"),
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = EVENT_CATEGORIES.map((category) => ({
    url: absoluteUrl(`/discover?category=${encodeURIComponent(category)}`),
    changeFrequency: "daily",
    priority: 0.7,
  }));

  const eligibleEvents = await prisma.event
    .findMany({
      where: {
        status: { in: [EventStatus.PUBLISHED, EventStatus.LIVE] },
        visibility: EventVisibility.PUBLIC,
        ticketSalesPaused: false,
        organization: {
          subjectModerationBans: {
            none: {
              scope: ModerationBanScope.GLOBAL_ORGANIZATION,
              status: ModerationBanStatus.ACTIVE,
            },
          },
        },
      },
      select: {
        id: true,
        category: true,
        coverImageUrl: true,
        updatedAt: true,
      },
      orderBy: [{ startAt: "asc" }],
      take: 1000,
    })
    .catch(() => []);

  const eventRoutes: MetadataRoute.Sitemap = eligibleEvents.map((event) => ({
    url: absoluteUrl(`/discover/${event.id}`),
    lastModified: event.updatedAt,
    changeFrequency: "daily",
    priority: 0.8,
    images: [resolveSeoImageUrl(event.coverImageUrl, event.category, event.id)],
  }));

  return [...staticRoutes, ...categoryRoutes, ...eventRoutes];
}

import type { MetadataRoute } from "next";
import { getSiteOrigin } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const origin = getSiteOrigin();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/discover", "/about", "/contact"],
        disallow: [
          "/api/",
          "/admin/",
          "/organizer/",
          "/staff/",
          "/attendee/",
          "/login",
          "/register",
          "/onboarding",
          "/context",
          "/profile",
          "/notifications",
          "/error",
          "/unauthorized",
          "/offline",
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}

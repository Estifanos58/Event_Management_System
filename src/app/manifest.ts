import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dinkinesh Events — Ticketing & Gate Operations",
    short_name: "Dinkinesh",
    description:
      "Production event management, offline-resilient gate check-in, and digital pass platform.",
    start_url: "/staff/checkin",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    theme_color: "#0B0D11",
    background_color: "#F8F8F6",
    categories: ["business", "productivity", "events"],
    icons: [
      {
        src: "/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icon-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Dinkinesh — Live Events & Venue Operations",
    short_name: "Dinkinesh",
    description:
      "Discover curated events, reserve tickets with instant holds, and manage venue gate check-in.",
    start_url: "/",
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
        purpose: "any",
      },
      {
        src: "/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Discover Events",
        short_name: "Discover",
        url: "/discover",
        description: "Browse upcoming conferences, concerts, and exhibitions",
      },
      {
        name: "My Tickets",
        short_name: "Tickets",
        url: "/attendee/tickets",
        description: "View digital passes and QR entry codes",
      },
      {
        name: "Staff Gate Check-In",
        short_name: "Check-In",
        url: "/staff/checkin",
        description: "Open venue gate ticket scanner",
      },
    ],
  };
}

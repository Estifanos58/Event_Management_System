import type { Metadata } from "next";
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { AppClientProviders } from "@/components/providers/app-client-providers";
import { ThemeProvider } from "@/components/theme/theme-provider";
import "./globals.css";

const displayFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const bodyFont = DM_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const monoFont = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Event Empire — Live Events, Ticketing & Venue Operations",
  description:
    "Discover curated conferences, live concerts, design exhibitions, and community gatherings with instant reservations and reliable venue check-in.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${displayFont.variable} ${bodyFont.variable} ${monoFont.variable}`}
    >
      <body className="min-h-screen bg-[#F8F8F6] font-sans text-[#0B0D11] antialiased selection:bg-[#E24A22]/15 selection:text-[#0B0D11]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0B0D11] focus:px-3.5 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to content
        </a>
        <ThemeProvider>
          <AppClientProviders>{children}</AppClientProviders>
        </ThemeProvider>
      </body>
    </html>
  );
}

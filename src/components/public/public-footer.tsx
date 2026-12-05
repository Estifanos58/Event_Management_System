import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export function PublicFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#0B0D11] text-[#F8F8F6]">
      <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="space-y-4">
            <Link
              href="/"
              className="inline-flex items-center gap-3 font-display text-xl font-extrabold tracking-tight text-white transition-opacity hover:opacity-85"
            >
              <svg
                viewBox="0 0 36 36"
                fill="none"
                className="h-8 w-8 shrink-0"
                aria-hidden="true"
              >
                <rect width="36" height="36" rx="9" fill="#181C24" />
                <path
                  d="M11 10H18.5C22.9183 10 26.5 13.5817 26.5 18C26.5 22.4183 22.9183 26 18.5 26H11V10Z"
                  stroke="#F8F8F6"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <circle cx="18" cy="18" r="3" fill="#E24A22" />
              </svg>
              <span>Dinkinesh</span>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-white/65">
              Curated live events, multi-provider payments, and offline-resilient gate check-in engineered for organizers and audiences across Addis Ababa and regional hubs.
            </p>
            <div className="pt-1">
              <Link
                href="/discover"
                className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF8F66] transition-colors hover:text-white"
              >
                Explore live directory
                <ArrowUpRight
                  className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-xs font-semibold tracking-wide text-white/90">
              Discovery
            </h2>
            <ul className="space-y-3 text-sm text-white/65">
              <li>
                <Link href="/discover" className="transition-colors hover:text-white">
                  All Upcoming Events
                </Link>
              </li>
              <li>
                <Link href="/discover?category=Tech" className="transition-colors hover:text-white">
                  Tech &amp; Engineering
                </Link>
              </li>
              <li>
                <Link href="/discover?category=Music" className="transition-colors hover:text-white">
                  Music &amp; Live Stages
                </Link>
              </li>
              <li>
                <Link href="/discover?category=Design" className="transition-colors hover:text-white">
                  Design &amp; Culture
                </Link>
              </li>
              <li>
                <Link href="/discover?category=Business" className="transition-colors hover:text-white">
                  Business &amp; Leadership
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <h2 className="text-xs font-semibold tracking-wide text-white/90">
              Organizer Platform
            </h2>
            <ul className="space-y-3 text-sm text-white/65">
              <li>
                <Link href="/register" className="transition-colors hover:text-white">
                  Launch Organizer Hub
                </Link>
              </li>
              <li>
                <Link href="/login" className="transition-colors hover:text-white">
                  Sign In to Workspace
                </Link>
              </li>
              <li>
                <Link href="/discover?eventType=HYBRID" className="transition-colors hover:text-white">
                  Hybrid &amp; Virtual Formats
                </Link>
              </li>
              <li>
                <Link href="/discover?availability=AVAILABLE" className="transition-colors hover:text-white">
                  Open Registrations
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <h2 className="text-xs font-semibold tracking-wide text-white/90">
              Company &amp; Support
            </h2>
            <ul className="space-y-3 text-sm text-white/65">
              <li>
                <Link href="/about" className="transition-colors hover:text-white">
                  About Dinkinesh
                </Link>
              </li>
              <li>
                <Link href="/contact" className="transition-colors hover:text-white">
                  Contact &amp; Support
                </Link>
              </li>
              <li>
                <Link href="/attendee/tickets" className="transition-colors hover:text-white">
                  Digital Ticket Wallet
                </Link>
              </li>
              <li>
                <Link href="/staff/checkin" className="transition-colors hover:text-white">
                  Gate Check-In Console
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-8 text-xs text-white/55 sm:flex-row sm:items-center">
          <p>Dinkinesh — Event Discovery, Ticketing &amp; Venue Operations</p>
          <p className="font-mono tabular-nums">
            Chapa · Telebirr · CBE Birr · SantimPay · Timezone-true schedules
          </p>
        </div>
      </div>
    </footer>
  );
}

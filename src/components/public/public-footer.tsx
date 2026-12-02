import Link from "next/link";

export function PublicFooter() {
  return (
    <footer className="border-t border-[#E6E3DC] bg-[#F2EFE9]/60">
      <div className="mx-auto w-full max-w-7xl px-6 py-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="space-y-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 font-display text-base font-extrabold tracking-tight text-[#0F1419]"
            >
              <span
                aria-hidden="true"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#0F1419] text-[11px] font-bold text-[#FAF9F6]"
              >
                EE
              </span>
              Event Empire
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-[#5C636E]">
              Live event discovery, multi-tier ticketing, and gate operations designed for regional organizers and audiences.
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0F1419]">
              Explore
            </h2>
            <ul className="space-y-2.5 text-sm text-[#5C636E]">
              <li>
                <Link href="/discover" className="transition-colors hover:text-[#0F1419]">
                  All Events
                </Link>
              </li>
              <li>
                <Link href="/discover?category=Tech" className="transition-colors hover:text-[#0F1419]">
                  Tech &amp; Engineering
                </Link>
              </li>
              <li>
                <Link href="/discover?category=Music" className="transition-colors hover:text-[#0F1419]">
                  Music &amp; Culture
                </Link>
              </li>
              <li>
                <Link href="/discover?category=Design" className="transition-colors hover:text-[#0F1419]">
                  Design Exhibitions
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0F1419]">
              Organizers
            </h2>
            <ul className="space-y-2.5 text-sm text-[#5C636E]">
              <li>
                <Link href="/register" className="transition-colors hover:text-[#0F1419]">
                  Create Account
                </Link>
              </li>
              <li>
                <Link href="/login" className="transition-colors hover:text-[#0F1419]">
                  Organizer Sign In
                </Link>
              </li>
              <li>
                <Link href="/discover?eventType=HYBRID" className="transition-colors hover:text-[#0F1419]">
                  Hybrid Formats
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0F1419]">
              Support
            </h2>
            <ul className="space-y-2.5 text-sm text-[#5C636E]">
              <li>
                <Link href="/about" className="transition-colors hover:text-[#0F1419]">
                  About the Platform
                </Link>
              </li>
              <li>
                <Link href="/contact" className="transition-colors hover:text-[#0F1419]">
                  Contact &amp; Escalation
                </Link>
              </li>
              <li>
                <Link href="/discover?availability=AVAILABLE" className="transition-colors hover:text-[#0F1419]">
                  Available Passes
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-[#E6E3DC] pt-6 text-xs text-[#5C636E] sm:flex-row sm:items-center">
          <p>Event Empire &mdash; Live ticketing and venue operations platform.</p>
          <p className="font-mono tabular-nums">Multi-region timezone accurate scheduling</p>
        </div>
      </div>
    </footer>
  );
}

import Link from "next/link";

export function PublicFooter() {
  return (
    <footer className="border-t border-[#E4E4DE] bg-[#F1F1EE]/75">
      <div className="mx-auto w-full max-w-7xl px-6 py-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="space-y-3">
            <Link
              href="/"
              className="inline-flex items-center font-display text-base font-extrabold tracking-tight text-[#0B0D11]"
            >
              Event Empire
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-[#575B66]">
              Live event discovery, multi-tier ticketing, and gate operations designed for regional organizers and audiences.
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-semibold text-[#0B0D11]">Explore</h2>
            <ul className="space-y-2.5 text-sm text-[#575B66]">
              <li>
                <Link href="/discover" className="transition-colors hover:text-[#0B0D11]">
                  All Events
                </Link>
              </li>
              <li>
                <Link href="/discover?category=Tech" className="transition-colors hover:text-[#0B0D11]">
                  Tech &amp; Engineering
                </Link>
              </li>
              <li>
                <Link href="/discover?category=Music" className="transition-colors hover:text-[#0B0D11]">
                  Music &amp; Culture
                </Link>
              </li>
              <li>
                <Link href="/discover?category=Design" className="transition-colors hover:text-[#0B0D11]">
                  Design Exhibitions
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-semibold text-[#0B0D11]">Organizers</h2>
            <ul className="space-y-2.5 text-sm text-[#575B66]">
              <li>
                <Link href="/register" className="transition-colors hover:text-[#0B0D11]">
                  Create Account
                </Link>
              </li>
              <li>
                <Link href="/login" className="transition-colors hover:text-[#0B0D11]">
                  Organizer Sign In
                </Link>
              </li>
              <li>
                <Link href="/discover?eventType=HYBRID" className="transition-colors hover:text-[#0B0D11]">
                  Hybrid Formats
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-semibold text-[#0B0D11]">Support</h2>
            <ul className="space-y-2.5 text-sm text-[#575B66]">
              <li>
                <Link href="/about" className="transition-colors hover:text-[#0B0D11]">
                  About the Platform
                </Link>
              </li>
              <li>
                <Link href="/contact" className="transition-colors hover:text-[#0B0D11]">
                  Contact &amp; Escalation
                </Link>
              </li>
              <li>
                <Link href="/discover?availability=AVAILABLE" className="transition-colors hover:text-[#0B0D11]">
                  Available Passes
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-[#E4E4DE] pt-6 text-xs text-[#575B66] sm:flex-row sm:items-center">
          <p>Event Empire — Live ticketing and venue operations platform.</p>
          <p className="font-mono tabular-nums">Multi-region timezone accurate scheduling</p>
        </div>
      </div>
    </footer>
  );
}

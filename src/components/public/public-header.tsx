import Link from "next/link";
import { ScopeType } from "@prisma/client";
import { ArrowUpRight } from "lucide-react";
import { getServerSessionOrNull, resolveActiveContext } from "@/core/auth/session";

function getDashboardHref(
  session: NonNullable<Awaited<ReturnType<typeof getServerSessionOrNull>>>,
) {
  const context = resolveActiveContext(session, session.user.id);

  if (!context) {
    return "/attendee/dashboard";
  }

  if (context.type === ScopeType.PLATFORM) {
    return "/admin/dashboard";
  }

  if (context.type === ScopeType.ORGANIZATION) {
    return "/organizer/dashboard";
  }

  if (context.type === ScopeType.EVENT) {
    return "/staff/dashboard";
  }

  return "/attendee/dashboard";
}

type PublicHeaderProps = {
  activePath?: "home" | "discover" | "about" | "contact";
};

export async function PublicHeader({ activePath }: PublicHeaderProps) {
  const session = await getServerSessionOrNull().catch(() => null);
  const ctaHref = session ? getDashboardHref(session) : "/login";
  const ctaLabel = session ? "Dashboard" : "Sign in";

  const navItems: Array<{ href: string; label: string; key: PublicHeaderProps["activePath"] }> = [
    { href: "/discover", label: "Discover", key: "discover" },
    { href: "/#categories", label: "Categories", key: undefined },
    { href: "/about", label: "About", key: "about" },
    { href: "/contact", label: "Contact", key: "contact" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#E6E3DC]/90 bg-[#FAF9F6]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-8 px-6">
        <Link
          href="/"
          className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap font-display text-lg font-extrabold tracking-tight text-[#0F1419] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#0F1419] text-xs font-bold text-[#FAF9F6]"
          >
            EE
          </span>
          Event Empire
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {navItems.map((item) => {
            const isActive = item.key !== undefined && item.key === activePath;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap shrink-0 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28] ${
                  isActive
                    ? "text-[#0F1419] underline decoration-[#D94E28] decoration-2 underline-offset-8"
                    : "text-[#5C636E] hover:text-[#0F1419]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-3">
          <Link
            href="/discover"
            className="whitespace-nowrap shrink-0 text-sm font-medium text-[#5C636E] hover:text-[#0F1419] md:hidden"
          >
            Discover
          </Link>
          <Link
            href={ctaHref}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F1419] px-4 text-sm font-semibold text-[#FAF9F6] transition-colors duration-150 hover:bg-[#D94E28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]"
          >
            {ctaLabel}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </header>
  );
}

import Link from "next/link";
import { ScopeType } from "@prisma/client";
import { ArrowUpRight } from "lucide-react";
import { ScrollProgressLine } from "@/components/public/motion-primitives";
import { PublicMobileNav, type PublicNavItem } from "@/components/public/public-mobile-nav";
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

  const navItems: PublicNavItem[] = [
    { href: "/discover", label: "Discover", active: activePath === "discover" },
    { href: "/#categories", label: "Categories", active: false },
    { href: "/#organizers", label: "Organizers", active: false },
    { href: "/about", label: "About", active: activePath === "about" },
    { href: "/contact", label: "Contact", active: activePath === "contact" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#E4E4DE]/90 bg-[#F8F8F6]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
        <Link
          href="/"
          className="inline-flex shrink-0 items-center whitespace-nowrap font-display text-xl font-extrabold tracking-tight text-[#0B0D11] transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
        >
          Dinkinesh
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap shrink-0 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] ${
                item.active
                  ? "text-[#0B0D11] underline decoration-[#E24A22] decoration-2 underline-offset-8"
                  : "text-[#575B66] hover:text-[#0B0D11] hover:underline hover:decoration-[#DCDCD5] hover:underline-offset-8"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            href={ctaHref}
            className="group inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0B0D11] px-4 text-sm font-semibold text-[#F8F8F6] transition-colors duration-150 hover:bg-[#E24A22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22]"
          >
            {ctaLabel}
            <ArrowUpRight
              className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </Link>

          <PublicMobileNav items={navItems} ctaHref={ctaHref} ctaLabel={ctaLabel} />
        </div>
      </div>
      <ScrollProgressLine />
    </header>
  );
}

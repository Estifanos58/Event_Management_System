import Link from "next/link";
import { ScopeType } from "@prisma/client";
import { getServerSessionOrNull, resolveActiveContext } from "@/core/auth/session";

function getDashboardHref(session: NonNullable<Awaited<ReturnType<typeof getServerSessionOrNull>>>) {
  const context = resolveActiveContext(session, session.user.id);

  if (!context) return "/attendee/dashboard";
  if (context.type === ScopeType.PLATFORM) return "/admin/dashboard";
  if (context.type === ScopeType.ORGANIZATION) return "/organizer/dashboard";
  if (context.type === ScopeType.EVENT) return "/staff/dashboard";
  return "/attendee/dashboard";
}

export async function PublicHeader() {
  const session = await getServerSessionOrNull().catch(() => null);
  const dashboardHref = session ? getDashboardHref(session) : "/login";

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200/70 bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-3 sm:px-8">
        <Link
          href="/"
          className="flex items-center gap-3 text-lg font-bold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
        >
          <span className="inline-flex size-9 items-center justify-center rounded-xl bg-gray-950 text-sm font-extrabold text-white shadow-sm">E</span>
          <span>Event Empire</span>
        </Link>
        <nav className="flex items-center gap-1 text-sm" aria-label="Public navigation">
          <Link href="/discover" className="rounded-xl px-3 py-2 font-medium text-gray-600 transition-colors hover:bg-orange-50 hover:text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500">
            Discover
          </Link>
          <Link href="/about" className="hidden rounded-xl px-3 py-2 font-medium text-gray-600 transition-colors hover:bg-orange-50 hover:text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 sm:inline-flex">
            About
          </Link>
          <Link href="/contact" className="hidden rounded-xl px-3 py-2 font-medium text-gray-600 transition-colors hover:bg-orange-50 hover:text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 sm:inline-flex">
            Contact
          </Link>
          <Link href={dashboardHref} className="ml-1 rounded-xl bg-orange-500 px-4 py-2 font-semibold text-white transition-colors hover:bg-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500">
            {session ? "Dashboard" : "Login"}
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-gray-200/80 bg-white">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-5 py-7 text-sm text-gray-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p className="font-semibold text-gray-800">Event Empire</p>
        <nav className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Footer navigation">
          <Link href="/discover" className="transition-colors hover:text-orange-700">Explore events</Link>
          <Link href="/about" className="transition-colors hover:text-orange-700">About</Link>
          <Link href="/contact" className="transition-colors hover:text-orange-700">Support</Link>
        </nav>
        <p>© {new Date().getFullYear()} Event Empire</p>
      </div>
    </footer>
  );
}

"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  MotionPageTransition,
  WorkspaceMotionProvider,
} from "@/components/motion/workspace-motion";
import {
  ArrowLeftRight,
  Bell,
  Building2,
  Calendar,
  Compass,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  ShieldCheck,
  Ticket,
  User,
  Wallet,
  X,
} from "lucide-react";
import { PWAInstallButton } from "@/components/pwa/pwa-install-button";

type AppWorkspaceShellProps = {
  userName: string;
  userEmail: string;
  activeContextLabel: string;
  organizationAction: {
    href: string;
    label: string;
  };
  showOrganizer: boolean;
  showStaff: boolean;
  showAdmin: boolean;
  signOutAction: () => Promise<void>;
  children: ReactNode;
};

type NavItem = {
  href: string;
  label: string;
  icon: typeof Compass;
  matchPrefix: string;
};

export function AppWorkspaceShell({
  userName,
  userEmail,
  activeContextLabel,
  organizationAction,
  showOrganizer,
  showStaff,
  showAdmin,
  signOutAction,
  children,
}: AppWorkspaceShellProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const primaryLinks: NavItem[] = [
    {
      href: "/discover",
      label: "Discover",
      icon: Compass,
      matchPrefix: "/discover",
    },
    {
      href: "/attendee/dashboard",
      label: "Attendee Hub",
      icon: LayoutDashboard,
      matchPrefix: "/attendee/dashboard",
    },
    {
      href: "/attendee/tickets",
      label: "My Tickets",
      icon: Ticket,
      matchPrefix: "/attendee/tickets",
    },
    {
      href: "/attendee/orders",
      label: "Orders",
      icon: Wallet,
      matchPrefix: "/attendee/orders",
    },
  ];

  const workspaceLinks: NavItem[] = [
    ...(showOrganizer
      ? [
          {
            href: "/organizer/dashboard",
            label: "Organizer Hub",
            icon: Calendar,
            matchPrefix: "/organizer/dashboard",
          },
          {
            href: "/organizer/events",
            label: "Manage Events",
            icon: FileBarChart2,
            matchPrefix: "/organizer/events",
          },
        ]
      : []),
    ...(showStaff
      ? [
          {
            href: "/staff/dashboard",
            label: "Staff Operations",
            icon: ShieldCheck,
            matchPrefix: "/staff",
          },
        ]
      : []),
    ...(showAdmin
      ? [
          {
            href: "/admin/dashboard",
            label: "Admin Overview",
            icon: Shield,
            matchPrefix: "/admin/dashboard",
          },
          {
            href: "/admin/finance",
            label: "Platform Finance",
            icon: Building2,
            matchPrefix: "/admin/finance",
          },
        ]
      : []),
  ];

  const isActiveLink = (matchPrefix: string) =>
    pathname === matchPrefix || pathname.startsWith(`${matchPrefix}/`);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B0D11] text-white">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <Link
          href="/"
          onClick={() => setMobileMenuOpen(false)}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Dinkinesh
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav
        className="flex-1 space-y-6 overflow-y-auto px-3 py-5"
        aria-label="Workspace sections"
      >
        <div>
          <p className="px-3 pb-2 text-[11px] font-medium text-white/45">
            Attendee &amp; Discovery
          </p>
          <div className="space-y-1">
            {primaryLinks.map((item) => {
              const Icon = item.icon;
              const active = isActiveLink(item.matchPrefix);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? "text-white"
                      : "text-white/75 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="workspace-nav-active-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-[#E24A22]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <Icon className="relative z-10 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="relative z-10 truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        <div>
          <p className="px-3 pb-2 text-[11px] font-medium text-white/45">
            Operations &amp; Management
          </p>
          <div className="space-y-1">
            <Link
              href={organizationAction.href}
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Building2 className="h-4 w-4 shrink-0 text-[#FF8F66]" aria-hidden="true" />
                <span className="truncate">{organizationAction.label}</span>
              </span>
            </Link>

            {workspaceLinks.map((item) => {
              const Icon = item.icon;
              const active = isActiveLink(item.matchPrefix);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? "text-white"
                      : "text-white/75 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="workspace-nav-active-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-[#E24A22]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <Icon className="relative z-10 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="relative z-10 truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </nav>

      <div className="border-t border-white/10 p-3 space-y-2">
        <Link
          href="/context"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 transition-colors hover:bg-white/10"
        >
          <div className="min-w-0">
            <p className="text-[11px] text-white/50">Active Context</p>
            <p className="truncate text-xs font-semibold text-white">{activeContextLabel}</p>
          </div>
          <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-white/60" aria-hidden="true" />
        </Link>

        <div className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5">
          <Link
            href="/profile"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-w-0 items-center gap-2.5 text-left hover:opacity-85"
          >
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xs font-semibold text-white">
              {userName.slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold text-white">{userName}</span>
              <span className="block truncate text-[11px] text-white/50">{userEmail}</span>
            </span>
          </Link>

          <form action={signOutAction}>
            <button
              type="submit"
              aria-label="Sign out"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <WorkspaceMotionProvider>
      <div className="flex min-h-screen w-full bg-[#F8F8F6] text-[#0B0D11]">
        {/* Desktop Obsidian Sidebar */}
        <aside
          className="hidden w-64 shrink-0 border-r border-[#E4E4DE] lg:block"
          aria-label="Primary workspace navigation"
        >
          <div className="sticky top-0 h-screen">{sidebarContent}</div>
        </aside>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileMenuOpen ? (
            <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
              <motion.div
                initial={prefersReducedMotion ? undefined : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 bg-[#0B0D11]/60 backdrop-blur-[1px]"
                onClick={() => setMobileMenuOpen(false)}
              />
              <motion.aside
                initial={prefersReducedMotion ? undefined : { x: "-100%" }}
                animate={{ x: 0 }}
                exit={prefersReducedMotion ? undefined : { x: "-100%" }}
                transition={{ type: "spring", stiffness: 360, damping: 34 }}
                className="relative z-10 h-full w-72 max-w-[85vw] shadow-xl"
              >
                {sidebarContent}
              </motion.aside>
            </div>
          ) : null}
        </AnimatePresence>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Compact Top Workspace Bar */}
          <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#E4E4DE] bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open workspace navigation"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] text-[#0B0D11] lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>

              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-[#575B66]">
                  Workspace <span aria-hidden="true">·</span>{" "}
                  <span className="font-semibold text-[#0B0D11]">{activeContextLabel}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <PWAInstallButton />

              <Link
                href="/notifications"
                aria-label="Notifications"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E4DE] bg-white text-[#575B66] transition-colors hover:border-[#0B0D11] hover:text-[#0B0D11]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
              </Link>

              <Link
                href="/profile"
                aria-label="Profile settings"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E4E4DE] bg-[#F8F8F6] px-2.5 text-xs font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11]"
              >
                <User className="h-3.5 w-3.5 text-[#575B66]" aria-hidden="true" />
                <span className="hidden max-w-28 truncate sm:inline">{userName}</span>
              </Link>
            </div>
          </header>

          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8" id="main-content">
            <div className="mx-auto w-full max-w-6xl space-y-6">
              <MotionPageTransition routeKey={pathname}>
                <div className="space-y-6">{children}</div>
              </MotionPageTransition>
            </div>
          </main>
        </div>
      </div>
    </WorkspaceMotionProvider>
  );
}

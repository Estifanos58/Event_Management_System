import Link from "next/link";
import { ScopeType } from "@prisma/client";
import { ArrowUpRight, Compass, Ticket } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/core/db/prisma";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import { listDiscoverableEvents } from "@/domains/discovery/service";
import type { DiscoveryListResult } from "@/domains/discovery/types";
import { listMyNotifications } from "@/domains/notifications/service";
import { requireDashboardSnapshot } from "../../_lib/access";

const FALLBACK_EVENT_COVER = "/images/hero-gathering.jpg";

type DashboardUpcomingTicket = {
  id: string;
  status: string;
  event: {
    id: string;
    title: string;
    startAt: Date;
    timezone: string;
  };
  ticketClass: {
    name: string;
    type: string;
  };
};

type DashboardNotification = {
  id: string;
  type: string;
  subject: string | null;
  content: string;
  channel: string;
  status: string;
};

function formatDate(value: Date, timezone: string) {
  return formatDateTimeInTimezone(value, timezone);
}

export default async function AttendeeDashboardPage() {
  const snapshot = await requireDashboardSnapshot();
  const userId = snapshot.session.user.id;
  const now = new Date();
  const organizationContexts = snapshot.contexts.filter(
    (context) => context.type === ScopeType.ORGANIZATION,
  );

  const organizationAction =
    organizationContexts.length === 0
      ? {
          href: "/onboarding",
          label: "Create organization",
        }
      : organizationContexts.length === 1
        ? {
            href: "/organizer/dashboard",
            label: organizationContexts[0].label,
          }
        : {
            href: "/context",
            label: "Switch organization",
          };

  const [ticketCount, activeReservations, pendingOrders, upcomingTickets, notifications, discover] =
    (await Promise.all([
      prisma.ticket.count({
        where: {
          OR: [{ ownerId: userId }, { attendeeId: userId }],
        },
      }),
      prisma.reservation.count({
        where: {
          userId,
          status: "PENDING",
          expiresAt: {
            gt: now,
          },
        },
      }),
      prisma.order.count({
        where: {
          buyerUserId: userId,
          status: {
            in: ["PENDING", "FAILED"],
          },
        },
      }),
      prisma.ticket.findMany({
        where: {
          OR: [{ ownerId: userId }, { attendeeId: userId }],
          status: {
            in: ["VALID", "USED"],
          },
          event: {
            startAt: {
              gte: now,
            },
          },
        },
        select: {
          id: true,
          status: true,
          event: {
            select: {
              id: true,
              title: true,
              startAt: true,
              timezone: true,
            },
          },
          ticketClass: {
            select: {
              name: true,
              type: true,
            },
          },
        },
        orderBy: {
          issuedAt: "asc",
        },
        take: 5,
      }),
      listMyNotifications({
        take: "5",
      }).catch(() => []),
      listDiscoverableEvents({
        page: "1",
        pageSize: "4",
        sort: "popularity",
      }).catch(() => null),
    ])) as [
      number,
      number,
      number,
      DashboardUpcomingTicket[],
      DashboardNotification[],
      DiscoveryListResult | null,
    ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4DE] pb-5">
        <div>
          <p className="text-xs font-medium text-[#575B66]">Attendee Workspace</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0B0D11]">
            Your Overview
          </h1>
          <p className="mt-1 text-sm text-[#575B66]">
            Active passes, pending checkouts, and curated events across Ethiopia and beyond.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/discover"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#E24A22] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#C43A16] whitespace-nowrap shrink-0"
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            Discover Events
          </Link>
          <Link
            href={organizationAction.href}
            className="inline-flex h-10 items-center rounded-xl border border-[#E4E4DE] bg-white px-4 text-sm font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11] whitespace-nowrap shrink-0"
          >
            {organizationAction.label}
          </Link>
        </div>
      </header>

      <main className="space-y-6">
        <section className="grid gap-4 sm:grid-cols-3">
          <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
            <p className="text-xs font-medium text-[#575B66]">Total Tickets</p>
            <p className="mt-2 font-display text-3xl font-bold text-[#0B0D11] tabular-nums">
              {ticketCount}
            </p>
            <p className="mt-1 text-xs text-[#575B66]">Issued &amp; transferred passes</p>
          </article>

          <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
            <p className="text-xs font-medium text-[#575B66]">Active Reservations</p>
            <p className="mt-2 font-display text-3xl font-bold text-[#0B0D11] tabular-nums">
              {activeReservations}
            </p>
            <p className="mt-1 text-xs text-[#575B66]">Inventory holds waiting checkout</p>
          </article>

          <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
            <p className="text-xs font-medium text-[#575B66]">Pending Orders</p>
            <p className="mt-2 font-display text-3xl font-bold text-[#0B0D11] tabular-nums">
              {pendingOrders}
            </p>
            <p className="mt-1 text-xs text-[#575B66]">Awaiting payment confirmation</p>
          </article>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b border-[#E4E4DE] pb-4">
              <div>
                <CardTitle>Upcoming Passes</CardTitle>
                <CardDescription>Events you are scheduled to attend.</CardDescription>
              </div>
              <Link
                href="/attendee/tickets"
                className="text-xs font-semibold text-[#E24A22] hover:underline whitespace-nowrap shrink-0"
              >
                All tickets
              </Link>
            </CardHeader>
            <CardContent className="pt-5">
              {upcomingTickets.length === 0 ? (
                <div className="flex h-36 flex-col items-center justify-center rounded-xl border border-dashed border-[#E4E4DE] bg-[#F8F8F6] text-center">
                  <Ticket className="h-5 w-5 text-[#575B66]" aria-hidden="true" />
                  <p className="mt-2 text-sm text-[#575B66]">No upcoming passes yet.</p>
                  <Link
                    href="/discover"
                    className="mt-1.5 text-xs font-semibold text-[#E24A22] hover:underline"
                  >
                    Browse live events
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-[#E4E4DE]">
                  {upcomingTickets.map((ticket) => (
                    <li
                      key={ticket.id}
                      className="flex items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-bold text-[#0B0D11]">
                          {ticket.event.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#575B66] tabular-nums">
                          {ticket.ticketClass.name} ({ticket.ticketClass.type}) ·{" "}
                          {formatDate(ticket.event.startAt, ticket.event.timezone)}
                        </p>
                      </div>
                      <Link
                        href={`/attendee/tickets/${ticket.id}`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E4E4DE] bg-[#F8F8F6] px-2.5 text-xs font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11] whitespace-nowrap shrink-0"
                      >
                        Pass
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-[#E4E4DE] pb-4">
              <CardTitle>Recent Notifications</CardTitle>
              <CardDescription>Order confirmations, transfers, and reminders.</CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              {notifications.length === 0 ? (
                <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-[#E4E4DE] bg-[#F8F8F6]">
                  <p className="text-sm text-[#575B66]">No notifications yet.</p>
                </div>
              ) : (
                <ul className="divide-y divide-[#E4E4DE] text-sm">
                  {notifications.map((notification) => (
                    <li key={notification.id} className="py-3 first:pt-0 last:pb-0">
                      <p className="font-semibold text-[#0B0D11]">
                        {notification.subject ?? notification.type}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-[#575B66]">
                        {notification.content}
                      </p>
                      <p className="mt-1.5 font-mono text-[11px] text-[#575B66]">
                        {notification.channel} · {notification.status}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>

        <section>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b border-[#E4E4DE] pb-4">
              <div>
                <CardTitle>Recommended Discover Picks</CardTitle>
                <CardDescription>
                  Popular upcoming experiences open for reservation.
                </CardDescription>
              </div>
              <Link
                href="/attendee/events"
                className="text-xs font-semibold text-[#E24A22] hover:underline whitespace-nowrap shrink-0"
              >
                Explore catalog
              </Link>
            </CardHeader>
            <CardContent className="pt-5">
              {!discover || discover.items.length === 0 ? (
                <p className="text-sm text-[#575B66]">
                  No discover recommendations are available right now.
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {discover.items.map((item) => (
                    <article
                      key={item.id}
                      className="group overflow-hidden rounded-xl border border-[#E4E4DE] bg-white transition-colors hover:border-[#0B0D11]"
                    >
                      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#F3F2EE]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.coverImageUrl ?? FALLBACK_EVENT_COVER}
                          alt={item.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      </div>
                      <div className="p-4">
                        <p className="font-mono text-[11px] font-medium text-[#575B66]">
                          {item.venueMode} · {item.organizer.region}
                        </p>
                        <h3 className="mt-1 font-display text-base font-bold text-[#0B0D11]">
                          {item.title}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-xs text-[#575B66]">
                          {item.description ?? "Explore ticket tiers, venue seating, and schedule details."}
                        </p>
                        <div className="mt-4 flex flex-wrap items-center gap-2.5">
                          <Link
                            href={`/attendee/checkout/${item.id}`}
                            className="inline-flex h-8 items-center rounded-lg bg-[#0B0D11] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1E232B] whitespace-nowrap shrink-0"
                          >
                            Book tickets
                          </Link>
                          <Link
                            href={`/attendee/events/${item.id}`}
                            className="inline-flex h-8 items-center rounded-lg border border-[#E4E4DE] px-3 text-xs font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11] whitespace-nowrap shrink-0"
                          >
                            View details
                          </Link>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}

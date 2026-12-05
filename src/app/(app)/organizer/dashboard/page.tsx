import Link from "next/link";
import { Calendar, PauseCircle, Plus, Radio, Sparkles } from "lucide-react";
import {
  MotionPageHeader,
  MotionSection,
  MotionStatCard,
  MotionStatGrid,
} from "@/components/motion/workspace-motion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { OrganizerDashboardCharts } from "@/components/organizer/analytics/organizer-dashboard-charts";
import { prisma } from "@/core/db/prisma";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import { getEventsOverviewSnapshot } from "@/domains/events/service";
import { listMyNotifications } from "@/domains/notifications/service";

const TREND_DAYS = 30;

function toDayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function toDayLabel(date: Date) {
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export default async function OrganizerDashboardPage() {
  const [overview, notifications] = await Promise.all([
    getEventsOverviewSnapshot(),
    listMyNotifications({ take: "6" }).catch(() => []),
  ]);

  if (!overview) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-gray-500">
          Organizer dashboard is unavailable right now.
        </CardContent>
      </Card>
    );
  }

  const now = new Date();
  const trendStart = new Date();
  trendStart.setDate(trendStart.getDate() - (TREND_DAYS - 1));
  trendStart.setHours(0, 0, 0, 0);

  const totalEvents = overview.events.length;
  const upcomingEvents = overview.events.filter((event) => event.startAt >= now);
  const liveEvents = overview.events.filter((event) => event.status === "LIVE");
  const publishedEvents = overview.events.filter((event) => event.status === "PUBLISHED");
  const pausedSalesEvents = overview.events.filter((event) => event.ticketSalesPaused);
  const eventIds = overview.events.map((event) => event.id);

  const [ordersInTrend, ticketsInTrend, checkinsInTrend] =
    eventIds.length > 0
      ? await Promise.all([
          prisma.order.findMany({
            where: {
              eventId: {
                in: eventIds,
              },
              status: "COMPLETED",
              completedAt: {
                gte: trendStart,
              },
            },
            select: {
              eventId: true,
              completedAt: true,
              totalAmount: true,
              currency: true,
            },
          }),
          prisma.ticket.findMany({
            where: {
              eventId: {
                in: eventIds,
              },
              issuedAt: {
                gte: trendStart,
              },
            },
            select: {
              eventId: true,
              issuedAt: true,
            },
          }),
          prisma.checkInEvent.findMany({
            where: {
              eventId: {
                in: eventIds,
              },
              status: "ACCEPTED",
              scannedAt: {
                gte: trendStart,
              },
            },
            select: {
              eventId: true,
              scannedAt: true,
            },
          }),
        ])
      : [[], [], []];

  const trendSeed = new Map<
    string,
    {
      day: string;
      revenue: number;
      orders: number;
      tickets: number;
      checkins: number;
    }
  >();

  for (let index = 0; index < TREND_DAYS; index += 1) {
    const date = new Date(trendStart);
    date.setDate(trendStart.getDate() + index);

    trendSeed.set(toDayKey(date), {
      day: toDayLabel(date),
      revenue: 0,
      orders: 0,
      tickets: 0,
      checkins: 0,
    });
  }

  const eventMetricMap = new Map<
    string,
    {
      label: string;
      revenue: number;
      orders: number;
      checkins: number;
    }
  >();

  for (const event of overview.events) {
    eventMetricMap.set(event.id, {
      label: event.title,
      revenue: 0,
      orders: 0,
      checkins: 0,
    });
  }

  for (const order of ordersInTrend) {
    if (!order.completedAt) {
      continue;
    }

    const bucket = trendSeed.get(toDayKey(order.completedAt));
    if (bucket) {
      bucket.orders += 1;
      bucket.revenue += Number(order.totalAmount);
    }

    const metric = eventMetricMap.get(order.eventId);
    if (metric) {
      metric.orders += 1;
      metric.revenue += Number(order.totalAmount);
    }
  }

  for (const ticket of ticketsInTrend) {
    const bucket = trendSeed.get(toDayKey(ticket.issuedAt));
    if (bucket) {
      bucket.tickets += 1;
    }
  }

  for (const checkin of checkinsInTrend) {
    const bucket = trendSeed.get(toDayKey(checkin.scannedAt));
    if (bucket) {
      bucket.checkins += 1;
    }

    const metric = eventMetricMap.get(checkin.eventId);
    if (metric) {
      metric.checkins += 1;
    }
  }

  const eventStatusCount = new Map<string, number>();
  for (const event of overview.events) {
    eventStatusCount.set(event.status, (eventStatusCount.get(event.status) ?? 0) + 1);
  }

  const eventStatusBreakdown = Array.from(eventStatusCount.entries()).map(([status, value]) => ({
    status,
    value,
  }));

  const topEvents = Array.from(eventMetricMap.values())
    .sort((left, right) => {
      if (right.revenue !== left.revenue) {
        return right.revenue - left.revenue;
      }

      if (right.orders !== left.orders) {
        return right.orders - left.orders;
      }

      return right.checkins - left.checkins;
    })
    .slice(0, 8);

  const totals = Array.from(trendSeed.values()).reduce(
    (sum, day) => {
      sum.tickets += day.tickets;
      sum.checkins += day.checkins;
      return sum;
    },
    {
      tickets: 0,
      checkins: 0,
    },
  );

  const currency = ordersInTrend[0]?.currency ?? "USD";

  return (
    <div className="space-y-6">
      <MotionPageHeader
        eyebrow="Organizer Operations"
        title="Organizer Hub"
        description={`Active context: ${overview.activeContext.type} / ${overview.activeContext.id}`}
        actions={
          <>
            <Link
              href="/organizer/events/new"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#E24A22] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#C43A16] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Event
            </Link>
            <Link
              href="/organizer/events"
              className="inline-flex h-10 items-center rounded-xl border border-[#E4E4DE] bg-white px-4 text-sm font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11] whitespace-nowrap shrink-0"
            >
              Manage All
            </Link>
          </>
        }
      />

      <MotionStatGrid className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MotionStatCard
          label="Total Events"
          value={totalEvents}
          hint="Across your active organization"
          accent="terracotta"
          icon={<Calendar className="h-4 w-4" aria-hidden="true" />}
        />
        <MotionStatCard
          label="Upcoming"
          value={upcomingEvents.length}
          hint="Scheduled future start dates"
          accent="emerald"
          icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
        />
        <MotionStatCard
          label="Live Events"
          value={liveEvents.length}
          hint={`${publishedEvents.length} published in catalog`}
          accent="default"
          icon={<Radio className="h-4 w-4" aria-hidden="true" />}
        />
        <MotionStatCard
          label="Sales Paused"
          value={pausedSalesEvents.length}
          hint="Events with ticket holds paused"
          accent="amber"
          icon={<PauseCircle className="h-4 w-4" aria-hidden="true" />}
        />
      </MotionStatGrid>

      <MotionSection>
        <OrganizerDashboardCharts
          currency={currency}
          dailyTrend={Array.from(trendSeed.values())}
          eventStatusBreakdown={eventStatusBreakdown}
          topEvents={topEvents}
          conversion={{
            tickets: totals.tickets,
            checkins: totals.checkins,
          }}
        />
      </MotionSection>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Upcoming Event Timeline</CardTitle>
            <CardDescription>Next events in your current scope.</CardDescription>
          </CardHeader>
          <CardContent>
            {upcomingEvents.length === 0 ? (
              <div className="flex h-32 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50">
                <p className="text-sm text-gray-500">No upcoming events found.</p>
              </div>
            ) : (
              <ul className="space-y-3">
                {upcomingEvents.slice(0, 8).map((event) => (
                  <li key={event.id} className="group relative rounded-xl border border-gray-100 bg-white p-4 transition-all hover:-translate-y-0.5 hover:shadow-md">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-bold text-gray-900">{event.title}</p>
                        <p className="mt-1.5 flex items-center gap-2 text-xs font-medium text-gray-500">
                          <span className="flex h-2 w-2 rounded-full bg-orange-500"></span>
                          {formatDateTimeInTimezone(event.startAt, event.timezone)} • Status:{" "}
                          <span className="lowercase">{event.status}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Link href={`/organizer/events/${event.id}`} className="text-sm font-semibold text-orange-500 hover:text-orange-600 transition-colors">
                          Workspace
                        </Link>
                        <Link href={`/organizer/events/${event.id}/edit`} className="text-sm font-semibold text-gray-600 hover:text-gray-900 transition-colors">
                          Edit
                        </Link>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Notifications</CardTitle>
            <CardDescription>Latest system and event messages.</CardDescription>
          </CardHeader>
          <CardContent>
            {notifications.length === 0 ? (
               <div className="flex h-32 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50">
                 <p className="text-sm text-gray-500">No recent notifications.</p>
               </div>
            ) : (
              <ul className="space-y-3 text-sm">
                {notifications.map((notification) => (
                  <li key={notification.id} className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                    <p className="font-semibold text-gray-900">
                      {notification.subject ?? notification.type}
                    </p>
                    <p className="mt-1 line-clamp-2 text-gray-500">{notification.content}</p>
                    <p className="mt-2 text-xs font-medium uppercase tracking-wider text-gray-400">
                      {notification.channel} • {notification.status}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

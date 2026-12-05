import Link from "next/link";
import { ArrowUpRight, QrCode } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/core/db/prisma";
import { formatEventScheduleRange } from "@/core/time/timezone";
import { requireDashboardSnapshot } from "@/app/(app)/_lib/access";

type StaffDashboardEventRow = {
  id: string;
  title: string;
  status: string;
  timezone: string;
  startAt: Date;
  endAt: Date;
};

export default async function StaffDashboardPage() {
  const snapshot = await requireDashboardSnapshot();

  const assignedEventIds = Array.from(
    new Set(
      snapshot.contexts
        .filter((context) => context.type === "EVENT")
        .map((context) => context.id),
    ),
  );

  if (assignedEventIds.length === 0) {
    return (
      <Card>
        <CardHeader className="border-b border-[#E4E4DE] pb-4">
          <CardTitle>Staff Gate Operations</CardTitle>
          <CardDescription>
            You do not have any event-scoped staff assignments in your active context.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <p className="text-sm text-[#575B66]">
            Ask an event organizer to assign you to an event gate, then refresh this workspace.
          </p>
        </CardContent>
      </Card>
    );
  }

  const events = (await prisma.event.findMany({
    where: {
      id: {
        in: assignedEventIds,
      },
    },
    orderBy: {
      startAt: "asc",
    },
    select: {
      id: true,
      title: true,
      status: true,
      timezone: true,
      startAt: true,
      endAt: true,
    },
  })) as StaffDashboardEventRow[];

  const [acceptedCheckIns, rejectedCheckIns, duplicateCheckIns] = await Promise.all([
    prisma.checkInEvent.count({
      where: {
        eventId: {
          in: assignedEventIds,
        },
        status: "ACCEPTED",
      },
    }),
    prisma.checkInEvent.count({
      where: {
        eventId: {
          in: assignedEventIds,
        },
        status: "REJECTED",
      },
    }),
    prisma.checkInEvent.count({
      where: {
        eventId: {
          in: assignedEventIds,
        },
        status: "DUPLICATE",
      },
    }),
  ]);

  const liveEvents = events.filter((event) => event.status === "LIVE");

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4DE] pb-5">
        <div>
          <p className="text-xs font-medium text-[#575B66]">Gate Operations</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0B0D11]">
            Staff Command Snapshot
          </h1>
          <p className="mt-1 text-sm text-[#575B66]">
            Check-in throughput, offline sync readiness, and gate assignments.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 rounded-xl border border-[#E4E4DE] bg-white px-3.5 py-2 text-xs font-medium text-[#0B0D11] tabular-nums">
          <QrCode className="h-4 w-4 text-[#E24A22]" aria-hidden="true" />
          {liveEvents.length} live {liveEvents.length === 1 ? "event" : "events"}
        </div>
      </header>

      <main className="space-y-6">
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
            <p className="text-xs font-medium text-[#575B66]">Assigned Events</p>
            <p className="mt-2 font-display text-3xl font-bold text-[#0B0D11] tabular-nums">
              {events.length}
            </p>
          </article>
          <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
            <p className="text-xs font-medium text-[#575B66]">Accepted Scans</p>
            <p className="mt-2 font-display text-3xl font-bold text-emerald-700 tabular-nums">
              {acceptedCheckIns}
            </p>
          </article>
          <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
            <p className="text-xs font-medium text-[#575B66]">Rejected Scans</p>
            <p className="mt-2 font-display text-3xl font-bold text-rose-700 tabular-nums">
              {rejectedCheckIns}
            </p>
          </article>
          <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
            <p className="text-xs font-medium text-[#575B66]">Duplicate Attempts</p>
            <p className="mt-2 font-display text-3xl font-bold text-amber-700 tabular-nums">
              {duplicateCheckIns}
            </p>
          </article>
        </section>

        <section>
          <Card>
            <CardHeader className="border-b border-[#E4E4DE] pb-4">
              <CardTitle>Assigned Event Gate Consoles</CardTitle>
              <CardDescription>
                Open an event console for live QR verification, offline queue sync, and incident reports.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              <ul className="divide-y divide-[#E4E4DE]">
                {events.map((event) => (
                  <li
                    key={event.id}
                    className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold uppercase text-[#E24A22]">
                          {event.status}
                        </span>
                        <span className="font-mono text-xs text-[#575B66]">{event.timezone}</span>
                      </div>
                      <p className="mt-1 font-display text-base font-bold text-[#0B0D11]">
                        {event.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#575B66] tabular-nums">
                        {formatEventScheduleRange(event.startAt, event.endAt, event.timezone)}
                      </p>
                    </div>

                    <Link
                      href={`/staff/events/${event.id}`}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#E24A22] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#C43A16] whitespace-nowrap shrink-0"
                    >
                      Open Console
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}

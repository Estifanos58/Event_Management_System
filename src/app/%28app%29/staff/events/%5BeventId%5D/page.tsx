import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/core/db/prisma";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import { getEventDetailSnapshot } from "@/domains/events/service";
import { StaffCheckInOpsConsole } from "@/components/staff/checkin/checkin-ops-console";
import { CheckInRealtimeConsole } from "@/components/staff/realtime/checkin-realtime-console";

type RecentCheckInRow = {
  id: string;
  status: string;
  reason: string | null;
  scannedAt: Date;
  gate: {
    name: string;
  };
  ticket: {
    id: string;
    attendee: {
      name: string | null;
    };
  };
  scanner: {
    name: string | null;
  };
};

type StaffEventOperationsPageProps = {
  params: Promise<{
    eventId: string;
  }>;
};

function scanStatusTextClass(status: string) {
  if (status === "ACCEPTED") {
    return "text-emerald-700";
  }
  if (status === "REJECTED") {
    return "text-rose-700";
  }
  if (status === "DUPLICATE") {
    return "text-amber-700";
  }
  return "text-[#575B66]";
}

export default async function StaffEventOperationsPage({
  params,
}: StaffEventOperationsPageProps) {
  const { eventId } = await params;
  const snapshot = await getEventDetailSnapshot(eventId);

  if (!snapshot) {
    return (
      <Card>
        <CardContent className="py-10 text-sm text-[#575B66]">
          Event operations are unavailable in the current context.
        </CardContent>
      </Card>
    );
  }

  const { event } = snapshot;
  const gates = event.gates.map((gate) => ({
    id: gate.id,
    name: gate.name,
    code: gate.code,
  }));

  const recentCheckIns = (await prisma.checkInEvent.findMany({
    where: {
      eventId,
    },
    orderBy: {
      scannedAt: "desc",
    },
    take: 20,
    select: {
      id: true,
      status: true,
      reason: true,
      scannedAt: true,
      gate: {
        select: {
          name: true,
        },
      },
      ticket: {
        select: {
          id: true,
          attendee: {
            select: {
              name: true,
            },
          },
        },
      },
      scanner: {
        select: {
          name: true,
        },
      },
    },
  })) as RecentCheckInRow[];

  return (
    <div className="space-y-6">
      <header className="border-b border-[#E4E4DE] pb-5">
        <p className="font-mono text-xs font-medium text-[#575B66]">
          Staff Gate Console · {event.status}
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0B0D11]">
          {event.title}
        </h1>
        <p className="mt-1 text-sm text-[#575B66] tabular-nums">
          {formatDateTimeInTimezone(event.startAt, event.timezone)} –{" "}
          {formatDateTimeInTimezone(event.endAt, event.timezone)} ({event.timezone})
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
          <p className="text-xs font-medium text-[#575B66]">Event Status</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#0B0D11]">{event.status}</p>
        </article>
        <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
          <p className="text-xs font-medium text-[#575B66]">Registered Gates</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#0B0D11] tabular-nums">
            {gates.length}
          </p>
        </article>
        <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
          <p className="text-xs font-medium text-[#575B66]">Recent Scans Logged</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#0B0D11] tabular-nums">
            {recentCheckIns.length}
          </p>
        </article>
        <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
          <p className="text-xs font-medium text-[#575B66]">Timezone</p>
          <p className="mt-2 font-mono text-sm font-semibold text-[#0B0D11]">{event.timezone}</p>
        </article>
      </section>

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <StaffCheckInOpsConsole
          key={`ops-${event.id}`}
          eventId={event.id}
          eventTitle={event.title}
          gates={gates}
        />

        <CheckInRealtimeConsole key={`realtime-${event.id}`} eventId={event.id} />
      </div>

      <Card>
        <CardHeader className="border-b border-[#E4E4DE] pb-4">
          <CardTitle>Recent Check-In History</CardTitle>
          <CardDescription>
            Latest persisted scans across all gates and offline synchronizations.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          {recentCheckIns.length === 0 ? (
            <p className="text-sm text-[#575B66]">No check-ins have been recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E4E4DE] text-left text-xs font-semibold text-[#575B66]">
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Gate</th>
                    <th className="py-2 pr-4">Attendee</th>
                    <th className="py-2 pr-4">Scanner</th>
                    <th className="py-2 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4DE]">
                  {recentCheckIns.map((entry) => (
                    <tr key={entry.id} className="align-top">
                      <td className="py-3 pr-4">
                        <p className={`font-mono text-xs font-semibold ${scanStatusTextClass(entry.status)}`}>
                          {entry.status}
                        </p>
                        {entry.reason ? (
                          <p className="mt-0.5 text-xs text-[#575B66]">{entry.reason}</p>
                        ) : null}
                      </td>
                      <td className="py-3 pr-4 font-medium text-[#0B0D11]">{entry.gate.name}</td>
                      <td className="py-3 pr-4 text-[#575B66]">
                        {entry.ticket.attendee.name || "Unnamed attendee"}
                      </td>
                      <td className="py-3 pr-4 text-[#575B66]">
                        {entry.scanner.name || "Unknown"}
                      </td>
                      <td className="py-3 text-right font-mono text-xs text-[#575B66] tabular-nums">
                        {formatDateTimeInTimezone(entry.scannedAt, event.timezone)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

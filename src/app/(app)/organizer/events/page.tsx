import Link from "next/link";
import { ScopeType } from "@prisma/client";
import { Calendar, Plus } from "lucide-react";
import { MotionPageHeader, MotionSection } from "@/components/motion/workspace-motion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { Select } from "@/components/ui/select";
import { prisma } from "@/core/db/prisma";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import { getEventsOverviewSnapshot } from "@/domains/events/service";

const PAGE_SIZE = 20;

type OrganizerEventsPageProps = {
  searchParams: Promise<{
    q?: string;
    status?: string;
    sales?: string;
    page?: string;
  }>;
};

function parsePage(value: string | undefined) {
  if (!value) {
    return 1;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 1;
  }

  return parsed;
}

function createPageHref(input: {
  page: number;
  q: string;
  status: string;
  sales: string;
}) {
  const qSegment = input.q.length > 0 ? `&q=${encodeURIComponent(input.q)}` : "";
  const statusSegment = input.status !== "ALL" ? `&status=${encodeURIComponent(input.status)}` : "";
  const salesSegment = input.sales !== "ALL" ? `&sales=${encodeURIComponent(input.sales)}` : "";

  return `/organizer/events?page=${input.page}${qSegment}${statusSegment}${salesSegment}`;
}

export default async function OrganizerEventsPage({ searchParams }: OrganizerEventsPageProps) {
  const params = await searchParams;
  const overview = await getEventsOverviewSnapshot();

  if (!overview) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-gray-500">
          Organizer events portfolio is unavailable right now.
        </CardContent>
      </Card>
    );
  }

  const q = params.q?.trim().toLowerCase() || "";
  const status = params.status?.trim() || "ALL";
  const sales = params.sales?.trim() || "ALL";
  const requestedPage = parsePage(params.page);

  const statusOptions = [
    "ALL",
    "DRAFT",
    "IN_REVIEW",
    "APPROVED",
    "PUBLISHED",
    "LIVE",
    "COMPLETED",
    "ARCHIVED",
    "CANCELLED",
    "POSTPONED",
  ];

  let contextWhereClause: Record<string, unknown> = {};

  if (overview.activeContext.type === ScopeType.ORGANIZATION) {
    contextWhereClause = {
      orgId: overview.activeContext.id,
    };
  } else if (overview.activeContext.type === ScopeType.EVENT) {
    contextWhereClause = {
      id: overview.activeContext.id,
    };
  } else if (overview.activeContext.type === ScopeType.PERSONAL) {
    contextWhereClause = {
      createdBy: overview.session.user.id,
    };
  }

  const whereClause = {
    ...contextWhereClause,
    ...(status !== "ALL" ? { status: status as never } : {}),
    ...(sales === "PAUSED"
      ? { ticketSalesPaused: true }
      : sales === "ACTIVE"
        ? { ticketSalesPaused: false }
        : {}),
    ...(q
      ? {
          OR: [
            {
              title: {
                contains: q,
                mode: "insensitive" as const,
              },
            },
            {
              slug: {
                contains: q,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };

  const totalEvents = overview.canReadEvents
    ? await prisma.event.count({
        where: whereClause,
      })
    : 0;

  const totalPages = Math.max(1, Math.ceil(totalEvents / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);

  const filteredEvents = overview.canReadEvents
    ? await prisma.event.findMany({
        where: whereClause,
        orderBy: {
          startAt: "asc",
        },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          title: true,
          slug: true,
          visibility: true,
          venueMode: true,
          registrationType: true,
          status: true,
          ticketSalesPaused: true,
          startAt: true,
          endAt: true,
          timezone: true,
          totalCapacity: true,
          waitlistEnabled: true,
        },
      })
    : [];

  return (
    <div className="space-y-6">
      <MotionPageHeader
        eyebrow="Event Portfolio"
        title="Organizer Events"
        description="Filter and manage your event portfolio by lifecycle state and ticket sales status."
        actions={
          overview.canManageEvents ? (
            <Link
              href="/organizer/events/new"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#E24A22] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#C43A16] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Event
            </Link>
          ) : undefined
        }
      />

      <MotionSection>
        <Card>
          <CardHeader className="border-b border-[#E4E4DE] pb-4">
            <CardTitle>Filter Portfolio</CardTitle>
            <CardDescription>
              Narrow events by title, slug, lifecycle status, or ticket sales state.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <form className="grid gap-3 lg:grid-cols-[1fr_220px_180px_auto]" method="get">
              <input type="hidden" name="page" value="1" />
              <label className="text-sm font-medium text-[#0B0D11]">
                Search title or slug
                <Input className="mt-1.5" name="q" defaultValue={params.q ?? ""} placeholder="Search events" />
              </label>

              <label className="text-sm font-medium text-[#0B0D11]">
                Status
                <Select className="mt-1.5" name="status" defaultValue={status}>
                  {statusOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </Select>
              </label>

              <label className="text-sm font-medium text-[#0B0D11]">
                Ticket sales
                <Select className="mt-1.5" name="sales" defaultValue={sales}>
                  <option value="ALL">ALL</option>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="PAUSED">PAUSED</option>
                </Select>
              </label>

              <div className="flex items-end gap-2">
                <button
                  type="submit"
                  className="inline-flex h-10 items-center rounded-xl bg-[#0B0D11] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1E222D]"
                >
                  Apply
                </button>
              </div>
            </form>
          </CardContent>
        </Card>
      </MotionSection>

      <MotionSection delay={0.05}>
        <Card>
          <CardHeader className="border-b border-[#E4E4DE] pb-4">
            <CardTitle>Portfolio ({totalEvents})</CardTitle>
            <CardDescription>
              Active context: {overview.activeContext.type} / {overview.activeContext.id} · Page {page} of {totalPages}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {!overview.canReadEvents ? (
              <p className="text-sm text-[#575B66]">You do not currently have event.read permission in this context.</p>
            ) : filteredEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E4E4DE] bg-[#F8F8F6] py-12 text-center">
                <Calendar className="h-6 w-6 text-[#575B66]" aria-hidden="true" />
                <p className="mt-2.5 text-sm font-medium text-[#0B0D11]">No events matched your current filters.</p>
                <p className="mt-1 text-xs text-[#575B66]">Adjust your search or create a new event.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E4E4DE] text-left font-mono text-[11px] uppercase tracking-wider text-[#575B66]">
                      <th className="py-2.5 pr-4">Event</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 pr-4">Schedule</th>
                      <th className="py-2.5 pr-4">Capacity</th>
                      <th className="py-2.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4DE]">
                    {filteredEvents.map((event) => (
                      <tr key={event.id} className="align-top transition-colors hover:bg-[#F8F8F6]/70">
                        <td className="py-3.5 pr-4">
                          <p className="font-display font-semibold text-[#0B0D11]">{event.title}</p>
                          <p className="mt-1 font-mono text-[11px] text-[#575B66]">
                            {event.visibility} · {event.venueMode} · {event.registrationType}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#575B66]">slug: {event.slug ?? "n/a"}</p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <span className="inline-flex items-center rounded-md border border-[#E4E4DE] bg-[#F8F8F6] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0B0D11]">
                            {event.status}
                          </span>
                          <p className="mt-1.5 font-mono text-[11px] text-[#575B66]">
                            Sales: {event.ticketSalesPaused ? "PAUSED" : "ACTIVE"}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-[#575B66] tabular-nums">
                          <p className="font-medium text-[#0B0D11]">{formatDateTimeInTimezone(event.startAt, event.timezone)}</p>
                          <p className="mt-1">
                            to {formatDateTimeInTimezone(event.endAt, event.timezone)}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px]">{event.timezone}</p>
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-[#575B66] tabular-nums">
                          <p className="font-mono font-semibold text-[#0B0D11]">{event.totalCapacity ?? "n/a"}</p>
                          <p className="mt-1">Waitlist: {event.waitlistEnabled ? "on" : "off"}</p>
                        </td>
                        <td className="py-3.5">
                          <div className="flex flex-wrap gap-2 text-xs">
                            <Link href={`/organizer/events/${event.id}`} className="font-semibold text-[#E24A22] hover:underline">
                              Workspace
                            </Link>
                            <Link href={`/organizer/events/${event.id}/edit`} className="font-semibold text-[#0B0D11] hover:underline">
                              Edit
                            </Link>
                            <Link href={`/organizer/events/${event.id}/analytics`} className="font-semibold text-[#575B66] hover:text-[#0B0D11] hover:underline">
                              Analytics
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {overview.canReadEvents ? (
              <PaginationControls
                summary={`Showing ${filteredEvents.length} events on this page`}
                previousHref={createPageHref({
                  page: Math.max(1, page - 1),
                  q,
                  status,
                  sales,
                })}
                nextHref={createPageHref({
                  page: Math.min(totalPages, page + 1),
                  q,
                  status,
                  sales,
                })}
              />
            ) : null}
          </CardContent>
        </Card>
      </MotionSection>
    </div>
  );
}

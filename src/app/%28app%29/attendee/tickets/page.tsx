import { TicketTransferStatus } from "@prisma/client";
import Link from "next/link";
import QRCode from "qrcode";
import { ArrowUpRight, QrCode } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { prisma } from "@/core/db/prisma";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import { requireDashboardSnapshot } from "../../_lib/access";

const INLINE_QR_PREVIEW_LIMIT = 12;
const PAGE_SIZE = 12;

type AttendeeTicketsPageProps = {
  searchParams: Promise<{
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

function createPageHref(page: number) {
  return `/attendee/tickets?page=${page}`;
}

function formatMoney(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

function ticketStatusClass(status: string) {
  if (status === "VALID") {
    return "border-emerald-300 bg-emerald-50 text-emerald-700";
  }
  if (status === "USED") {
    return "border-[#E4E4DE] bg-[#F3F2EE] text-[#575B66]";
  }
  return "border-rose-300 bg-rose-50 text-rose-700";
}

export default async function AttendeeTicketsPage({ searchParams }: AttendeeTicketsPageProps) {
  const params = await searchParams;
  const requestedPage = parsePage(params.page);
  const snapshot = await requireDashboardSnapshot();
  const userId = snapshot.session.user.id;

  const ticketWhereClause = {
    OR: [{ ownerId: userId }, { attendeeId: userId }],
  };

  const totalTickets = await prisma.ticket.count({
    where: ticketWhereClause,
  });

  const totalPages = Math.max(1, Math.ceil(totalTickets / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);

  const tickets = await prisma.ticket.findMany({
    where: ticketWhereClause,
    include: {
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
          id: true,
          name: true,
          type: true,
        },
      },
      order: {
        select: {
          id: true,
          status: true,
          totalAmount: true,
          currency: true,
          createdAt: true,
        },
      },
      transfers: {
        where: {
          status: TicketTransferStatus.PENDING,
        },
        orderBy: {
          createdAt: "desc",
        },
        take: 1,
      },
    },
    orderBy: {
      issuedAt: "desc",
    },
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  const qrPreviewByTicketId = new Map<string, string>();

  for (const ticket of tickets.slice(0, INLINE_QR_PREVIEW_LIMIT)) {
    const qrDataUrl = await QRCode.toDataURL(ticket.qrToken, {
      width: 116,
      margin: 1,
      errorCorrectionLevel: "M",
    }).catch(() => null);

    if (qrDataUrl) {
      qrPreviewByTicketId.set(ticket.id, qrDataUrl);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4DE] pb-5">
        <div>
          <p className="text-xs font-medium text-[#575B66]">Attendee Passes</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0B0D11]">
            Your Tickets
          </h1>
          <p className="mt-1 text-sm text-[#575B66]">
            Entry QR codes, digital wallet passes, and transfer history.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            href="/attendee/orders"
            className="inline-flex h-10 items-center rounded-xl border border-[#E4E4DE] bg-white px-4 text-sm font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11] whitespace-nowrap shrink-0"
          >
            Orders
          </Link>
          <Link
            href="/discover"
            className="inline-flex h-10 items-center rounded-xl bg-[#E24A22] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#C43A16] whitespace-nowrap shrink-0"
          >
            Browse Events
          </Link>
        </div>
      </header>

      <main>
        {tickets.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-14 text-center">
              <QrCode className="h-8 w-8 text-[#575B66]" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-[#0B0D11]">You have no tickets yet.</p>
              <p className="mt-1 text-xs text-[#575B66]">
                Reserve an event pass to unlock QR entry and digital wallet downloads.
              </p>
              <Link
                href="/discover"
                className="mt-5 inline-flex h-10 items-center rounded-xl bg-[#E24A22] px-4 text-sm font-semibold text-white hover:bg-[#C43A16]"
              >
                Discover events
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-5">
            <section className="grid gap-4 lg:grid-cols-2">
              {tickets.map((ticket) => {
                const qrSrc = qrPreviewByTicketId.get(ticket.id);
                return (
                  <article
                    key={ticket.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#E4E4DE] bg-white p-5 transition-colors hover:border-[#0B0D11]"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${ticketStatusClass(ticket.status)}`}
                          >
                            {ticket.status}
                          </span>
                          <span className="font-mono text-xs text-[#575B66]">
                            {ticket.ticketClass.name} · {ticket.ticketClass.type}
                          </span>
                        </div>

                        <h2 className="font-display text-lg font-bold leading-snug text-[#0B0D11]">
                          {ticket.event.title}
                        </h2>
                        <p className="text-xs text-[#575B66] tabular-nums">
                          {formatDateTimeInTimezone(ticket.event.startAt, ticket.event.timezone)}
                        </p>
                      </div>

                      <div className="shrink-0 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-1.5">
                        {qrSrc ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={qrSrc}
                            alt={`Ticket ${ticket.id} QR preview`}
                            className="h-20 w-20 rounded-lg bg-white p-1"
                          />
                        ) : (
                          <div className="flex h-20 w-20 items-center justify-center rounded-lg bg-white text-[#575B66]">
                            <QrCode className="h-7 w-7" aria-hidden="true" />
                          </div>
                        )}
                      </div>
                    </div>

                    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[#E4E4DE] pt-4 text-xs">
                      <div>
                        <dt className="text-[#575B66]">Order</dt>
                        <dd className="mt-0.5 truncate font-mono font-medium text-[#0B0D11]">
                          {ticket.order.id.slice(0, 12)}…
                        </dd>
                      </div>
                      <div className="text-right">
                        <dt className="text-[#575B66]">Total Paid</dt>
                        <dd className="mt-0.5 font-mono font-semibold text-[#0B0D11] tabular-nums">
                          {formatMoney(
                            Number(ticket.order.totalAmount.toString()),
                            ticket.order.currency,
                          )}
                        </dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-[#575B66]">Transfer Status</dt>
                        <dd className="mt-0.5 text-[#0B0D11]">
                          {ticket.transfers[0]
                            ? `Pending transfer expires ${ticket.transfers[0].expiresAt.toLocaleString()}`
                            : "No active transfer"}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4DE] pt-3.5">
                      <span className="font-mono text-[11px] text-[#575B66]">
                        ID: {ticket.id.slice(0, 10)}…
                      </span>
                      <Link
                        href={`/attendee/tickets/${ticket.id}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0B0D11] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E232B] whitespace-nowrap shrink-0"
                      >
                        Open Pass &amp; Wallet
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </section>

            <PaginationControls
              summary={`Page ${page} of ${totalPages} · ${totalTickets} tickets`}
              previousHref={createPageHref(Math.max(1, page - 1))}
              nextHref={createPageHref(Math.min(totalPages, page + 1))}
            />
          </div>
        )}
      </main>
    </div>
  );
}

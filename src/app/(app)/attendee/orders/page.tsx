import Link from "next/link";
import { Compass, ReceiptText } from "lucide-react";
import { MotionPageHeader, MotionSection } from "@/components/motion/workspace-motion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { prisma } from "@/core/db/prisma";
import { formatDateTimeInTimezone } from "@/core/time/timezone";
import { getMyOrderPaymentStatus } from "@/domains/ticketing/service";
import { requireDashboardSnapshot } from "../../_lib/access";

const PAGE_SIZE = 20;

type AttendeeOrder = {
  id: string;
  status: string;
  totalAmount: { toString(): string };
  currency: string;
  createdAt: Date;
  event: {
    id: string;
    title: string;
    startAt: Date;
    timezone: string;
  };
  paymentAttempts: Array<{
    id: string;
    status: string;
    provider: string;
    providerReference: string | null;
    updatedAt: Date;
  }>;
  tickets: Array<{
    id: string;
    status: string;
  }>;
};

const PENDING_CHAPA_STATUSES = new Set([
  "INITIATED",
  "PROCESSING",
  "REQUIRES_ACTION",
  "AUTHORIZED",
]);

type AttendeeOrdersPageProps = {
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
  return `/attendee/orders?page=${page}`;
}

async function loadAttendeeOrders(userId: string, page: number, pageSize: number) {
  return (await prisma.order.findMany({
    where: {
      buyerUserId: userId,
    },
    include: {
      event: {
        select: {
          id: true,
          title: true,
          startAt: true,
          timezone: true,
        },
      },
      paymentAttempts: {
        select: {
          id: true,
          status: true,
          provider: true,
          providerReference: true,
          updatedAt: true,
        },
        orderBy: {
          updatedAt: "desc",
        },
        take: 1,
      },
      tickets: {
        select: {
          id: true,
          status: true,
        },
        take: 5,
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    skip: (page - 1) * pageSize,
    take: pageSize,
  })) as AttendeeOrder[];
}

function formatMoney(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export default async function AttendeeOrdersPage({ searchParams }: AttendeeOrdersPageProps) {
  const params = await searchParams;
  const requestedPage = parsePage(params.page);
  const snapshot = await requireDashboardSnapshot();
  const userId = snapshot.session.user.id;
  const totalOrders = await prisma.order.count({
    where: {
      buyerUserId: userId,
    },
  });
  const totalPages = Math.max(1, Math.ceil(totalOrders / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);

  let orders = await loadAttendeeOrders(userId, page, PAGE_SIZE);

  const ordersNeedingSync = orders.filter((order) => {
    const latestAttempt = order.paymentAttempts[0];

    if (!latestAttempt || latestAttempt.provider !== "CHAPA") {
      return false;
    }

    if (order.status === "COMPLETED") {
      return false;
    }

    return (
      Boolean(latestAttempt.providerReference) &&
      PENDING_CHAPA_STATUSES.has(latestAttempt.status)
    );
  });

  if (ordersNeedingSync.length > 0) {
    await Promise.allSettled(
      ordersNeedingSync.slice(0, 12).map((order) =>
        getMyOrderPaymentStatus(order.event.id, order.id),
      ),
    );

    orders = await loadAttendeeOrders(userId, page, PAGE_SIZE);
  }

  return (
    <div className="space-y-6">
      <MotionPageHeader
        eyebrow="Billing & Receipts"
        title="Your Orders"
        description="Track payment lifecycle, event mapping, and issued ticket status per order."
        actions={
          <Link
            href="/discover"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#E24A22] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#C43A16] whitespace-nowrap shrink-0"
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            Discover Events
          </Link>
        }
      />

      <MotionSection>
        <Card>
          <CardHeader className="border-b border-[#E4E4DE] pb-4">
            <CardTitle>Order History ({totalOrders})</CardTitle>
            <CardDescription>
              Automatic status synchronization for pending payment gateway sessions.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {orders.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E4E4DE] bg-[#F8F8F6] py-12 text-center">
                <ReceiptText className="h-7 w-7 text-[#575B66]" aria-hidden="true" />
                <p className="mt-2.5 text-sm font-medium text-[#0B0D11]">No orders found for this account.</p>
                <p className="mt-1 text-xs text-[#575B66]">Reserve a ticket to create your first order.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#E4E4DE] text-left font-mono text-[11px] uppercase tracking-wider text-[#575B66]">
                        <th className="py-2.5 pr-4">Order</th>
                        <th className="py-2.5 pr-4">Event</th>
                        <th className="py-2.5 pr-4">Total</th>
                        <th className="py-2.5 pr-4">Payment</th>
                        <th className="py-2.5">Tickets</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E4DE]">
                      {orders.map((order) => {
                        const latestPaymentAttempt = order.paymentAttempts[0];

                        return (
                          <tr key={order.id} className="align-top transition-colors hover:bg-[#F8F8F6]/70">
                            <td className="py-3.5 pr-4 text-[#575B66]">
                              <p className="font-mono text-xs font-semibold text-[#0B0D11]">{order.id}</p>
                              <span className="mt-1 inline-flex items-center rounded-md border border-[#E4E4DE] bg-[#F8F8F6] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0B0D11]">
                                {order.status}
                              </span>
                              <p className="mt-1 text-[11px]">Created {order.createdAt.toLocaleString()}</p>
                            </td>
                            <td className="py-3.5 pr-4 text-[#575B66]">
                              <p className="font-display font-semibold text-[#0B0D11]">{order.event.title}</p>
                              <p className="mt-1 text-xs tabular-nums">
                                {formatDateTimeInTimezone(order.event.startAt, order.event.timezone)} · {order.event.timezone}
                              </p>
                            </td>
                            <td className="py-3.5 pr-4 font-mono font-semibold text-[#0B0D11] tabular-nums">
                              {formatMoney(Number(order.totalAmount.toString()), order.currency)}
                            </td>
                            <td className="py-3.5 pr-4 text-xs text-[#575B66]">
                              {latestPaymentAttempt ? (
                                <>
                                  <p className="font-mono font-medium text-[#0B0D11]">
                                    {latestPaymentAttempt.provider} · {latestPaymentAttempt.status}
                                  </p>
                                  <p className="mt-1 text-[11px]">
                                    Updated {latestPaymentAttempt.updatedAt.toLocaleString()}
                                  </p>
                                </>
                              ) : (
                                <p>No payment attempt</p>
                              )}
                            </td>
                            <td className="py-3.5 text-xs text-[#575B66]">
                              {order.tickets.length === 0 ? (
                                <p>No tickets issued</p>
                              ) : (
                                <ul className="space-y-1 font-mono text-[11px]">
                                  {order.tickets.map((ticket) => (
                                    <li key={ticket.id}>
                                      <Link href={`/attendee/tickets/${ticket.id}`} className="text-[#E24A22] hover:underline">
                                        {ticket.id.slice(0, 12)}…
                                      </Link>{" "}
                                      · {ticket.status}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <PaginationControls
                  summary={`Page ${page} of ${totalPages} · ${totalOrders} orders`}
                  previousHref={createPageHref(Math.max(1, page - 1))}
                  nextHref={createPageHref(Math.min(totalPages, page + 1))}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </MotionSection>
    </div>
  );
}

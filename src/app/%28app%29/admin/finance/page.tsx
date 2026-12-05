import Link from "next/link";
import { AdminFinanceCharts } from "@/components/admin/charts/admin-finance-charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getPlatformAdminFinanceSummary } from "@/domains/analytics/organizer";

type AdminFinancePageProps = {
  searchParams: Promise<{
    currency?: string;
  }>;
};

function formatMoney(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export default async function AdminFinancePage({ searchParams }: AdminFinancePageProps) {
  const query = await searchParams;
  const summary = await getPlatformAdminFinanceSummary(query.currency);
  const { activeCurrency, activeSummary, currencies, paymentStatusRows, cashflowBreakdown, disputeBreakdown } =
    summary;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4DE] pb-5">
        <div>
          <p className="text-xs font-medium text-[#575B66]">
            Platform Ledger · {activeCurrency}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0B0D11]">
            Platform Finance
          </h1>
          <p className="mt-1 text-sm text-[#575B66]">
            Currency-isolated order volume, settlements, fee capture, refunds, and payouts.
          </p>
        </div>

        {currencies.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0" role="group" aria-label="Filter by currency">
            {currencies.map((bucket) => {
              const active = bucket.currency === activeCurrency;
              return (
                <Link
                  key={bucket.currency}
                  href={`/admin/finance?currency=${encodeURIComponent(bucket.currency)}`}
                  className={`inline-flex h-9 items-center rounded-xl border px-3.5 font-mono text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "border-[#0B0D11] bg-[#0B0D11] text-white"
                      : "border-[#E4E4DE] bg-white text-[#0B0D11] hover:border-[#0B0D11]"
                  }`}
                >
                  {bucket.currency}
                </Link>
              );
            })}
          </div>
        ) : null}
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
          <p className="text-xs font-medium text-[#575B66]">
            Completed Order Volume ({activeCurrency})
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0B0D11] tabular-nums">
            {formatMoney(activeSummary.completedGross, activeCurrency)}
          </p>
          <p className="mt-1 text-xs text-[#575B66] tabular-nums">
            {activeSummary.ordersCount} completed orders
          </p>
        </article>

        <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
          <p className="text-xs font-medium text-[#575B66]">
            Platform Fees ({activeCurrency})
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0B0D11] tabular-nums">
            {formatMoney(activeSummary.platformFees, activeCurrency)}
          </p>
          <p className="mt-1 text-xs text-[#575B66] tabular-nums">
            Processor fees: {formatMoney(activeSummary.processorFees, activeCurrency)}
          </p>
        </article>

        <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
          <p className="text-xs font-medium text-[#575B66]">
            Completed Refunds ({activeCurrency})
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0B0D11] tabular-nums">
            {formatMoney(activeSummary.refundedAmount, activeCurrency)}
          </p>
          <p className="mt-1 text-xs text-[#575B66] tabular-nums">
            {activeSummary.refundedCount} processed refunds
          </p>
        </article>

        <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
          <p className="text-xs font-medium text-[#575B66]">
            Payout Volume ({activeCurrency})
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0B0D11] tabular-nums">
            {formatMoney(activeSummary.payoutAmount, activeCurrency)}
          </p>
          <p className="mt-1 text-xs text-[#575B66] tabular-nums">
            {activeSummary.payoutsCount} organizer payouts
          </p>
        </article>
      </section>

      <AdminFinanceCharts
        paymentStatus={paymentStatusRows.map((row) => ({
          status: row.status,
          attempts: row.attempts,
          amount: row.amount,
        }))}
        cashflowBreakdown={cashflowBreakdown}
        disputeBreakdown={disputeBreakdown}
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader className="border-b border-[#E4E4DE] pb-4">
            <CardTitle>Payment Attempts ({activeCurrency})</CardTitle>
            <CardDescription>
              Attempt count and ledger amount grouped strictly within {activeCurrency}.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {paymentStatusRows.length === 0 ? (
              <p className="text-sm text-[#575B66]">
                No payment attempts recorded in {activeCurrency}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[400px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E4E4DE] text-left text-xs font-semibold text-[#575B66]">
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 pr-4 text-right">Attempts</th>
                      <th className="py-2 text-right">Amount ({activeCurrency})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4DE]">
                    {paymentStatusRows.map((row) => (
                      <tr key={`${row.currency}-${row.status}`}>
                        <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#0B0D11]">
                          {row.status}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-xs text-[#575B66] tabular-nums">
                          {row.attempts}
                        </td>
                        <td className="py-3 text-right font-mono text-xs font-semibold text-[#0B0D11] tabular-nums">
                          {formatMoney(row.amount, row.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-[#E4E4DE] pb-4">
            <CardTitle>Dispute Risk Cases</CardTitle>
            <CardDescription>Open and resolved payment dispute investigations.</CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {disputeBreakdown.length === 0 ? (
              <p className="text-sm text-[#575B66]">No payment dispute risk cases found.</p>
            ) : (
              <ul className="divide-y divide-[#E4E4DE]">
                {disputeBreakdown.map((risk) => (
                  <li
                    key={risk.label}
                    className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                  >
                    <span className="font-mono text-xs font-semibold text-[#0B0D11]">
                      {risk.label}
                    </span>
                    <span className="font-mono text-xs text-[#575B66] tabular-nums">
                      {risk.value} cases
                    </span>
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

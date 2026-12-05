"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type PaymentStatusPoint = {
  status: string;
  attempts: number;
  amount: number;
};

type BreakdownPoint = {
  label: string;
  value: number;
};

type AdminFinanceChartsProps = {
  paymentStatus: PaymentStatusPoint[];
  cashflowBreakdown: BreakdownPoint[];
  disputeBreakdown: BreakdownPoint[];
};

const PIE_COLORS = ["#0B0D11", "#E24A22", "#0D9488", "#2563EB", "#D97706", "#DC2626"];

function fallbackBreakdown(input: BreakdownPoint[]) {
  if (input.length === 0) {
    return [{ label: "No Data", value: 1 }];
  }

  return input;
}

export function AdminFinanceCharts({
  paymentStatus,
  cashflowBreakdown,
  disputeBreakdown,
}: AdminFinanceChartsProps) {
  const safePaymentData = paymentStatus.length
    ? paymentStatus
    : [{ status: "NO_DATA", attempts: 1, amount: 0 }];
  const safeCashflow = fallbackBreakdown(cashflowBreakdown);
  const safeDisputes = fallbackBreakdown(disputeBreakdown);
  const totalCashflow = Math.max(1, safeCashflow.reduce((sum, item) => sum + item.value, 0));

  const cashflowRadial = safeCashflow.map((entry, index) => ({
    ...entry,
    fill: PIE_COLORS[index % PIE_COLORS.length],
  }));

  return (
    <section className="grid gap-4 xl:grid-cols-2">
      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">
          Payment Attempts by Status
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={safePaymentData}
                dataKey="attempts"
                nameKey="status"
                cx="50%"
                cy="50%"
                outerRadius={100}
                innerRadius={45}
                label
              >
                {safePaymentData.map((entry, index) => (
                  <Cell
                    key={`${entry.status}-${index}`}
                    fill={PIE_COLORS[index % PIE_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">
          Volume by Payment Status
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={safePaymentData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E4DE" />
              <XAxis dataKey="status" tick={{ fontSize: 11, fill: "#575B66" }} />
              <YAxis tick={{ fontSize: 11, fill: "#575B66" }} />
              <Tooltip />
              <Bar dataKey="amount" fill="#0D9488" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">Cashflow Mix</p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadialBarChart
              cx="50%"
              cy="50%"
              innerRadius="28%"
              outerRadius="88%"
              barSize={16}
              data={cashflowRadial}
            >
              <PolarAngleAxis type="number" domain={[0, totalCashflow]} tick={false} />
              <RadialBar dataKey="value" background />
              <Tooltip />
              <Legend />
            </RadialBarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">
          Dispute Cases by Status
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={safeDisputes} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E4DE" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#575B66" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#575B66" }} />
              <Tooltip />
              <Bar dataKey="value" fill="#E24A22" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}

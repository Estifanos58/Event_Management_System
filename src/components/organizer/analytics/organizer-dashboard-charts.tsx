"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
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

type TrendPoint = {
  day: string;
  revenue: number;
  orders: number;
  tickets: number;
  checkins: number;
};

type EventStatusPoint = {
  status: string;
  value: number;
};

type TopEventPoint = {
  label: string;
  revenue: number;
  orders: number;
  checkins: number;
};

type OrganizerDashboardChartsProps = {
  currency: string;
  dailyTrend: TrendPoint[];
  eventStatusBreakdown: EventStatusPoint[];
  topEvents: TopEventPoint[];
  conversion: {
    tickets: number;
    checkins: number;
  };
};

const PIE_COLORS = ["#E24A22", "#0B0D11", "#0D9488", "#2563EB", "#D97706"];

function formatMoney(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function OrganizerDashboardCharts({
  currency,
  dailyTrend,
  eventStatusBreakdown,
  topEvents,
  conversion,
}: OrganizerDashboardChartsProps) {
  const safeTrend = dailyTrend.length
    ? dailyTrend
    : [{ day: "No Data", revenue: 0, orders: 0, tickets: 0, checkins: 0 }];
  const safeStatus = eventStatusBreakdown.length
    ? eventStatusBreakdown
    : [{ status: "NO_DATA", value: 1 }];
  const safeTopEvents = topEvents.length
    ? topEvents
    : [{ label: "No Data", revenue: 0, orders: 0, checkins: 0 }];

  const checkedIn = Math.max(0, conversion.checkins);
  const notCheckedIn = Math.max(0, conversion.tickets - checkedIn);
  const conversionData = [
    {
      name: "Checked In",
      value: checkedIn,
      fill: "#0D9488",
    },
    {
      name: "Not Checked In",
      value: notCheckedIn,
      fill: "#D97706",
    },
  ];
  const conversionTotal = Math.max(1, checkedIn + notCheckedIn);
  const conversionRate = (checkedIn / conversionTotal) * 100;

  return (
    <section className="grid gap-4 xl:grid-cols-2">
      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="font-display text-sm font-bold text-[#0B0D11]">
            30-Day Revenue &amp; Order Trend ({currency})
          </p>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={safeTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E4DE" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#575B66" }} />
              <YAxis yAxisId="left" tick={{ fontSize: 11, fill: "#575B66" }} />
              <YAxis
                yAxisId="right"
                orientation="right"
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#575B66" }}
              />
              <Tooltip
                formatter={(value, name) => {
                  const numericValue =
                    typeof value === "number" ? value : Number(value ?? 0);

                  if (name === "revenue") {
                    return formatMoney(numericValue, currency);
                  }

                  return numericValue.toLocaleString();
                }}
              />
              <Legend />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="revenue"
                stroke="#E24A22"
                fill="#FDE8E1"
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="orders"
                stroke="#0B0D11"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">
          Top Events Drilldown (30 Days)
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={safeTopEvents} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E4DE" />
              <XAxis
                dataKey="label"
                interval={0}
                angle={-20}
                textAnchor="end"
                height={60}
                tick={{ fontSize: 11, fill: "#575B66" }}
              />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#575B66" }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="orders" fill="#0B0D11" radius={[4, 4, 0, 0]} />
              <Bar dataKey="checkins" fill="#0D9488" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">
          Event Lifecycle Mix
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={safeStatus}
                dataKey="value"
                nameKey="status"
                cx="50%"
                cy="50%"
                outerRadius={95}
                innerRadius={45}
                label
              >
                {safeStatus.map((entry, index) => (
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
          Attendance Conversion
        </p>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadialBarChart
              cx="50%"
              cy="50%"
              innerRadius="32%"
              outerRadius="88%"
              barSize={20}
              data={conversionData}
            >
              <PolarAngleAxis type="number" domain={[0, conversionTotal]} tick={false} />
              <RadialBar dataKey="value" background />
              <Tooltip />
              <Legend />
            </RadialBarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs text-[#575B66]">
          Check-in conversion:{" "}
          <span className="font-mono font-semibold text-[#0B0D11] tabular-nums">
            {conversionRate.toFixed(1)}%
          </span>
        </p>
      </div>
    </section>
  );
}

"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type EventAnalyticsPoint = {
  day: string;
  orders: number;
  tickets: number;
  checkins: number;
  revenue: number;
};

type BreakdownPoint = {
  label: string;
  value: number;
};

type EventAnalyticsChartsProps = {
  data: EventAnalyticsPoint[];
  orderStatusBreakdown: BreakdownPoint[];
  attendanceBreakdown: BreakdownPoint[];
};

const PIE_COLORS = ["#E24A22", "#0D9488", "#0B0D11", "#2563EB", "#D97706"];

function normalizedBreakdown(input: BreakdownPoint[]) {
  const total = input.reduce((sum, item) => sum + item.value, 0);

  if (total <= 0) {
    return [{ label: "No Data", value: 1 }];
  }

  return input;
}

export function EventAnalyticsCharts({
  data,
  orderStatusBreakdown,
  attendanceBreakdown,
}: EventAnalyticsChartsProps) {
  const safeOrderStatus = normalizedBreakdown(orderStatusBreakdown);
  const safeAttendance = normalizedBreakdown(attendanceBreakdown);

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">
          Orders, Tickets &amp; Check-Ins
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E4DE" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#575B66" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#575B66" }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="orders" fill="#0B0D11" radius={[4, 4, 0, 0]} />
              <Bar dataKey="tickets" fill="#0D9488" radius={[4, 4, 0, 0]} />
              <Bar dataKey="checkins" fill="#E24A22" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">Revenue Trend</p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E4DE" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#575B66" }} />
              <YAxis tick={{ fontSize: 11, fill: "#575B66" }} />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="revenue"
                stroke="#E24A22"
                strokeWidth={2.2}
                dot={{ r: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">
          Attendance Velocity
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E4DE" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#575B66" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#575B66" }} />
              <Tooltip />
              <Legend />
              <Area type="monotone" dataKey="tickets" stroke="#0B0D11" fill="#E4E4DE" />
              <Area type="monotone" dataKey="checkins" stroke="#0D9488" fill="#99F6E4" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">Order Status Mix</p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={safeOrderStatus}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                outerRadius={84}
                innerRadius={36}
                label
              >
                {safeOrderStatus.map((entry, index) => (
                  <Cell
                    key={`${entry.label}-${index}`}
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

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5 xl:col-span-2">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">
          Attendance Composition
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={safeAttendance}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                outerRadius={90}
                innerRadius={42}
                label
              >
                {safeAttendance.map((entry, index) => (
                  <Cell
                    key={`${entry.label}-${index}`}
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
    </div>
  );
}

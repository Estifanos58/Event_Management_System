"use client";

import {
  Area,
  AreaChart,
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

type GrowthPoint = {
  day: string;
  users: number;
  events: number;
  sessions: number;
};

type BreakdownPoint = {
  label: string;
  value: number;
};

type AdminDashboardChartsProps = {
  growthTrend: GrowthPoint[];
  eventStatusBreakdown: BreakdownPoint[];
  auditActionBreakdown: BreakdownPoint[];
  emailVerification: {
    verified: number;
    unverified: number;
  };
};

const PIE_COLORS = ["#E24A22", "#0B0D11", "#0D9488", "#2563EB", "#D97706", "#DC2626"];

function safeBreakdownData(input: BreakdownPoint[]) {
  if (input.length === 0) {
    return [{ label: "No Data", value: 1 }];
  }

  return input;
}

export function AdminDashboardCharts({
  growthTrend,
  eventStatusBreakdown,
  auditActionBreakdown,
  emailVerification,
}: AdminDashboardChartsProps) {
  const verificationData = [
    {
      name: "Verified",
      value: emailVerification.verified,
      fill: "#0D9488",
    },
    {
      name: "Unverified",
      value: emailVerification.unverified,
      fill: "#DC2626",
    },
  ];
  const safeVerificationTotal = Math.max(
    1,
    emailVerification.verified + emailVerification.unverified,
  );
  const verifiedPercent = (emailVerification.verified / safeVerificationTotal) * 100;

  return (
    <section className="grid gap-4 xl:grid-cols-2">
      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">
          30-Day Platform Growth Trend
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={growthTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E4DE" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#575B66" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#575B66" }} />
              <Tooltip />
              <Legend />
              <Area
                type="monotone"
                dataKey="users"
                stroke="#E24A22"
                fill="#FDE8E1"
                fillOpacity={0.85}
              />
              <Area
                type="monotone"
                dataKey="events"
                stroke="#0B0D11"
                fill="#E4E4DE"
                fillOpacity={0.65}
              />
              <Area
                type="monotone"
                dataKey="sessions"
                stroke="#0D9488"
                fill="#99F6E4"
                fillOpacity={0.35}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">
          Event Status Distribution
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={safeBreakdownData(eventStatusBreakdown)}
              margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E4DE" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#575B66" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#575B66" }} />
              <Tooltip />
              <Bar dataKey="value" fill="#0B0D11" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">
          Audit Action Composition (30 Days)
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={safeBreakdownData(auditActionBreakdown)}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                outerRadius={95}
                innerRadius={45}
                label
              >
                {safeBreakdownData(auditActionBreakdown).map((entry, index) => (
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

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
        <p className="mb-3 font-display text-sm font-bold text-[#0B0D11]">
          Email Verification Health
        </p>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadialBarChart
              cx="50%"
              cy="50%"
              innerRadius="35%"
              outerRadius="90%"
              barSize={26}
              data={verificationData}
              startAngle={180}
              endAngle={0}
            >
              <PolarAngleAxis type="number" domain={[0, safeVerificationTotal]} tick={false} />
              <RadialBar background dataKey="value" />
              <Tooltip />
              <Legend />
            </RadialBarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs text-[#575B66]">
          Verified accounts:{" "}
          <span className="font-mono font-semibold text-[#0B0D11] tabular-nums">
            {verifiedPercent.toFixed(1)}%
          </span>
        </p>
      </div>
    </section>
  );
}

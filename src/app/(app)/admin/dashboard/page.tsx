import Link from "next/link";
import { AdminDashboardCharts } from "@/components/admin/charts/admin-dashboard-charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getPlatformAdminDashboardAnalytics } from "@/domains/analytics/organizer";

const TREND_DAYS = 30;

export default async function AdminDashboardPage() {
  const analytics = await getPlatformAdminDashboardAnalytics(TREND_DAYS);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4DE] pb-5">
        <div>
          <p className="text-xs font-medium text-[#575B66]">Platform Administration</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0B0D11]">
            Platform Overview
          </h1>
          <p className="mt-1 text-sm text-[#575B66]">
            SQL-aggregated platform growth, active session posture, and governance audit activity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/admin/finance"
            className="inline-flex h-10 items-center rounded-xl bg-[#0B0D11] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1E232B] whitespace-nowrap shrink-0"
          >
            Platform Finance
          </Link>
          <Link
            href="/admin/moderation"
            className="inline-flex h-10 items-center rounded-xl border border-[#E4E4DE] bg-white px-4 text-sm font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11] whitespace-nowrap shrink-0"
          >
            Moderation Queue
          </Link>
        </div>
      </header>

      <main className="space-y-6">
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
            <p className="text-xs font-medium text-[#575B66]">Registered Users</p>
            <p className="mt-2 font-display text-3xl font-bold text-[#0B0D11] tabular-nums">
              {analytics.usersCount}
            </p>
            <p className="mt-1 text-xs text-[#575B66] tabular-nums">
              {analytics.emailVerification.verified} verified emails
            </p>
          </article>

          <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
            <p className="text-xs font-medium text-[#575B66]">Organizations</p>
            <p className="mt-2 font-display text-3xl font-bold text-[#0B0D11] tabular-nums">
              {analytics.organizationsCount}
            </p>
            <p className="mt-1 text-xs text-[#575B66]">Active organizer workspaces</p>
          </article>

          <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
            <p className="text-xs font-medium text-[#575B66]">Total Events</p>
            <p className="mt-2 font-display text-3xl font-bold text-[#0B0D11] tabular-nums">
              {analytics.eventsCount}
            </p>
            <p className="mt-1 text-xs text-[#575B66]">Across all statuses</p>
          </article>

          <article className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
            <p className="text-xs font-medium text-[#575B66]">Active Sessions</p>
            <p className="mt-2 font-display text-3xl font-bold text-[#0B0D11] tabular-nums">
              {analytics.activeSessionsCount}
            </p>
            <p className="mt-1 text-xs text-[#575B66]">Unexpired authenticated sessions</p>
          </article>
        </section>

        <AdminDashboardCharts
          growthTrend={analytics.growthTrend}
          eventStatusBreakdown={analytics.eventStatusBreakdown}
          auditActionBreakdown={analytics.auditActionBreakdown}
          emailVerification={analytics.emailVerification}
        />

        <section className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b border-[#E4E4DE] pb-4">
              <div>
                <CardTitle>Recent Audit Activity</CardTitle>
                <CardDescription>Latest privileged actions across platform boundaries.</CardDescription>
              </div>
              <Link
                href="/admin/audit"
                className="text-xs font-semibold text-[#E24A22] hover:underline whitespace-nowrap shrink-0"
              >
                Full log
              </Link>
            </CardHeader>
            <CardContent className="pt-5">
              {analytics.recentAuditEvents.length === 0 ? (
                <p className="text-sm text-[#575B66]">No audit events recorded.</p>
              ) : (
                <ul className="divide-y divide-[#E4E4DE]">
                  {analytics.recentAuditEvents.map((event) => (
                    <li key={event.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-mono text-xs font-semibold text-[#0B0D11]">
                          {event.action}
                        </p>
                        <span className="font-mono text-[11px] text-[#575B66] tabular-nums">
                          {event.createdAt.toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-xs text-[#575B66]">
                        {event.scopeType}:{event.scopeId} → {event.targetType}:{event.targetId}
                      </p>
                      <p className="mt-0.5 text-xs text-[#575B66]">
                        Actor: {event.actor?.name || event.actor?.email || "System"}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b border-[#E4E4DE] pb-4">
              <div>
                <CardTitle>Newest Accounts</CardTitle>
                <CardDescription>Recent user registrations and email verification posture.</CardDescription>
              </div>
              <Link
                href="/admin/users"
                className="text-xs font-semibold text-[#E24A22] hover:underline whitespace-nowrap shrink-0"
              >
                Manage users
              </Link>
            </CardHeader>
            <CardContent className="pt-5">
              {analytics.newestUsers.length === 0 ? (
                <p className="text-sm text-[#575B66]">No users found.</p>
              ) : (
                <ul className="divide-y divide-[#E4E4DE]">
                  {analytics.newestUsers.map((user) => (
                    <li
                      key={user.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#0B0D11]">{user.name}</p>
                        <p className="truncate font-mono text-xs text-[#575B66]">{user.email}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                            user.emailVerified
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                              : "border-amber-300 bg-amber-50 text-amber-700"
                          }`}
                        >
                          {user.emailVerified ? "Verified" : "Unverified"}
                        </span>
                        <p className="mt-1 font-mono text-[11px] text-[#575B66] tabular-nums">
                          {user.createdAt.toLocaleDateString()}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}

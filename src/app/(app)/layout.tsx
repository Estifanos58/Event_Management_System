import type { Metadata } from "next";
import { ScopeType } from "@prisma/client";
import { AppWorkspaceShell } from "@/components/layout/app-workspace-shell";
import { BanStatusBanner } from "@/components/layout/ban-status-banner";
import { signOutAction } from "@/domains/identity/actions";
import { listActiveBansForUser } from "@/domains/moderation/service";
import {
  getActiveContextLabel,
  hasAdminAccess,
  hasOrganizerAccess,
  hasStaffAccess,
  requireDashboardSnapshot,
} from "./_lib/access";

export const metadata: Metadata = {
  title: "Workspace",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const snapshot = await requireDashboardSnapshot();
  const activeBans = await listActiveBansForUser(snapshot.session.user.id);

  const organizationContext = snapshot.contexts.find(
    (context) => context.type === ScopeType.ORGANIZATION,
  );
  const organizationAction = organizationContext
    ? {
        href: "/organizer/dashboard",
        label: organizationContext.label,
      }
    : {
        href: "/onboarding",
        label: "Create Organization",
      };

  const showOrganizer = hasOrganizerAccess(snapshot);
  const showStaff = hasStaffAccess(snapshot);
  const showAdmin = hasAdminAccess(snapshot);
  const activeContextLabel = getActiveContextLabel(snapshot);

  return (
    <AppWorkspaceShell
      userName={snapshot.session.user.name || snapshot.session.user.email}
      userEmail={snapshot.session.user.email}
      activeContextLabel={activeContextLabel}
      organizationAction={organizationAction}
      showOrganizer={showOrganizer}
      showStaff={showStaff}
      showAdmin={showAdmin}
      signOutAction={signOutAction}
    >
      <BanStatusBanner bans={activeBans} />
      {children}
    </AppWorkspaceShell>
  );
}

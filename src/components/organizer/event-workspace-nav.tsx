"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const WORKSPACE_LINKS = [
  { label: "Overview", segment: "" },
  { label: "Edit", segment: "edit" },
  { label: "Sessions", segment: "sessions" },
  { label: "Tickets", segment: "tickets" },
  { label: "Sales", segment: "sales" },
  { label: "Attendees", segment: "attendees" },
  { label: "Staff", segment: "staff" },
  { label: "Gates & 3D Map", segment: "gates" },
  { label: "Analytics", segment: "analytics" },
  { label: "Finance", segment: "finance" },
  { label: "Engagement", segment: "engagement" },
  { label: "Integrations", segment: "integrations" },
  { label: "Settings", segment: "settings" },
] as const;

export function EventWorkspaceNav({ eventId }: { eventId: string }) {
  const pathname = usePathname();
  const basePath = `/organizer/events/${eventId}`;

  return (
    <nav
      aria-label="Event workspace sections"
      className="-mb-px flex items-center gap-1 overflow-x-auto border-b border-[#E4E4DE] px-1"
    >
      {WORKSPACE_LINKS.map((link) => {
        const href = link.segment ? `${basePath}/${link.segment}` : basePath;
        const active = link.segment
          ? pathname === href || pathname.startsWith(`${href}/`)
          : pathname === basePath;

        return (
          <Link
            key={link.label}
            href={href}
            className={`inline-flex h-10 items-center border-b-2 px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              active
                ? "border-[#E24A22] text-[#0B0D11]"
                : "border-transparent text-[#575B66] hover:border-[#E4E4DE] hover:text-[#0B0D11]"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

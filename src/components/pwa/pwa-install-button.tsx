"use client";

import { Download } from "lucide-react";
import { usePWAInstall } from "@/hooks/use-pwa-install";

export function PWAInstallButton({ className = "" }: { className?: string }) {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();

  if (isInstalled) {
    return null;
  }

  if (canInstall) {
    return (
      <button
        type="button"
        onClick={() => void promptInstall()}
        className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#E4E4DE] bg-white px-2.5 text-xs font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11] ${className}`}
      >
        <Download className="h-3.5 w-3.5 text-[#E24A22]" aria-hidden="true" />
        Install Scanner App
      </button>
    );
  }

  if (isIOS) {
    return (
      <span
        title="Open Share menu and tap Add to Home Screen"
        className={`hidden items-center gap-1 rounded-lg border border-[#E4E4DE] bg-[#F8F8F6] px-2.5 py-1 text-[11px] font-medium text-[#575B66] sm:inline-flex ${className}`}
      >
        iOS: Share → Add to Home Screen
      </span>
    );
  }

  return null;
}

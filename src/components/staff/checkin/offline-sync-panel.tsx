"use client";

import { RefreshCw, Trash2, Wifi, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  OfflineQueuedScan,
  SyncOfflineCheckInResult,
} from "@/components/staff/checkin/types";

type OfflineSyncPanelProps = {
  queue: OfflineQueuedScan[];
  syncing: boolean;
  isOnline?: boolean;
  lastSyncResult: SyncOfflineCheckInResult | null;
  onSync: () => Promise<void> | void;
  onClear: () => void;
};

function outcomeBadge(status: string) {
  if (status === "ACCEPTED") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "DUPLICATE") return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

export function OfflineSyncPanel({
  queue,
  syncing,
  isOnline = true,
  lastSyncResult,
  onSync,
  onClear,
}: OfflineSyncPanelProps) {
  return (
    <section className="space-y-4 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <p className="font-display text-sm font-bold text-[#0B0D11]">
              Offline Sync Queue
            </p>
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                isOnline
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-amber-300 bg-amber-50 text-amber-800"
              }`}
            >
              {isOnline ? (
                <Wifi className="h-3 w-3" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3 w-3" aria-hidden="true" />
              )}
              {isOnline ? "ONLINE" : "OFFLINE"}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#575B66]">
            Buffered scans persist locally and replay automatically on reconnect.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={onClear}
            disabled={queue.length === 0 || syncing}
            className="gap-1 whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </Button>
          <Button
            size="sm"
            onClick={onSync}
            disabled={queue.length === 0 || syncing || !isOnline}
            className="gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {syncing ? "Syncing..." : `Sync (${queue.length})`}
          </Button>
        </div>
      </div>

      {lastSyncResult ? (
        <div className="space-y-2 rounded-lg border border-[#E4E4DE] bg-white p-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 font-mono text-[#0B0D11] tabular-nums">
            <span>Processed: {lastSyncResult.processed}</span>
            <span className="text-emerald-700">Accepted: {lastSyncResult.accepted}</span>
            <span className="text-amber-700">Duplicate: {lastSyncResult.duplicate}</span>
            <span className="text-rose-700">
              Rejected/Err: {lastSyncResult.rejected + lastSyncResult.failed}
            </span>
          </div>
          {lastSyncResult.results.length > 0 ? (
            <div className="max-h-36 space-y-1.5 overflow-y-auto pt-1">
              {lastSyncResult.results.slice(0, 15).map((item) => (
                <div
                  key={item.clientScanId}
                  className="flex items-center justify-between gap-2 rounded border border-[#E4E4DE] px-2.5 py-1.5"
                >
                  <span className="truncate font-mono text-[11px] text-[#575B66]">
                    {item.clientScanId}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${outcomeBadge(item.status)}`}
                  >
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {queue.length > 0 ? (
        <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
          {queue.slice(0, 30).map((item) => (
            <article
              key={item.clientScanId}
              className="rounded-lg border border-[#E4E4DE] bg-white p-3 text-xs text-[#575B66]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-[#0B0D11]">
                  {item.manualOverride ? "Manual override" : "Scanner flow"}
                </p>
                <span className="font-mono text-[11px]">
                  {new Date(item.scannedAt).toLocaleTimeString()}
                </span>
              </div>
              <p className="mt-1">Gate: {item.gateId}</p>
              <p className="mt-0.5 truncate font-mono text-[11px]">
                Scan ID: {item.clientScanId}
              </p>
            </article>
          ))}
        </div>
      ) : (
        <p className="text-xs text-[#575B66]">No pending scans in local queue.</p>
      )}
    </section>
  );
}

"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { IncidentLogForm } from "@/components/staff/checkin/incident-log-form";
import { ManualCheckInForm } from "@/components/staff/checkin/manual-checkin-form";
import { OfflineSyncPanel } from "@/components/staff/checkin/offline-sync-panel";
import { ScanTicketForm } from "@/components/staff/checkin/scan-ticket-form";
import type {
  CheckInMetricsSnapshot,
  CheckInResultRecord,
  OfflineQueuedScan,
  StaffGateOption,
  SyncOfflineCheckInResult,
} from "@/components/staff/checkin/types";

type StaffCheckInOpsConsoleProps = {
  eventId: string;
  eventTitle: string;
  gates: StaffGateOption[];
};

type ApiErrorPayload = {
  error?: string;
};

type ScanResponse = {
  result: CheckInResultRecord;
};

type MetricsResponse = {
  metrics: CheckInMetricsSnapshot;
};

type SyncResponse = {
  result: SyncOfflineCheckInResult;
};

function queueStorageKey(eventId: string) {
  return `dinkinesh.offlineScans.v1.${eventId}`;
}

function legacyQueueStorageKey(eventId: string) {
  return `staff-offline-checkin:${eventId}`;
}

function getDeviceId() {
  if (typeof window === "undefined") {
    return "staff-web";
  }

  const storageKey = "staff-checkin-device-id";
  const existing = window.localStorage.getItem(storageKey);

  if (existing) {
    return existing;
  }

  const created =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `device-${Date.now()}`;

  window.localStorage.setItem(storageKey, created);
  return created;
}

async function requestJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init);
  const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload & T;

  if (!response.ok) {
    throw new Error(payload.error ?? "Request failed.");
  }

  return payload as T;
}

function statusBadgeClass(status: string) {
  if (status === "ACCEPTED") {
    return "border-emerald-300 bg-emerald-50 text-emerald-700";
  }

  if (status === "REJECTED") {
    return "border-rose-300 bg-rose-50 text-rose-700";
  }

  if (status === "DUPLICATE") {
    return "border-amber-300 bg-amber-50 text-amber-700";
  }

  return "border-[#E4E4DE] bg-[#F3F2EE] text-[#575B66]";
}

export function StaffCheckInOpsConsole({
  eventId,
  eventTitle,
  gates,
}: StaffCheckInOpsConsoleProps) {
  const [deviceId] = useState(getDeviceId);
  const [recentResults, setRecentResults] = useState<CheckInResultRecord[]>([]);
  const [lastSyncResult, setLastSyncResult] = useState<SyncOfflineCheckInResult | null>(null);
  const [isOnline, setIsOnline] = useState(() => {
    if (typeof navigator === "undefined") {
      return true;
    }

    return navigator.onLine;
  });
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedScan[]>(() => {
    if (typeof window === "undefined") {
      return [];
    }

    const raw =
      window.localStorage.getItem(queueStorageKey(eventId)) ??
      window.localStorage.getItem(legacyQueueStorageKey(eventId));
    if (!raw) {
      return [];
    }

    try {
      const parsed = JSON.parse(raw) as OfflineQueuedScan[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(queueStorageKey(eventId), JSON.stringify(offlineQueue));
  }, [eventId, offlineQueue]);

  useEffect(() => {
    const markOnline = () => {
      setIsOnline(true);
    };
    const markOffline = () => setIsOnline(false);

    window.addEventListener("online", markOnline);
    window.addEventListener("offline", markOffline);

    return () => {
      window.removeEventListener("online", markOnline);
      window.removeEventListener("offline", markOffline);
    };
  }, []);

  const syncMutation = useMutation({
    mutationFn: async () => {
      const payload = await requestJson<SyncResponse>(`/api/events/${eventId}/checkin/sync`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          scans: offlineQueue.map((scan) => ({
            gateId: scan.gateId,
            scannedAt: scan.scannedAt,
            clientScanId: scan.clientScanId,
            deviceId: scan.deviceId,
            mode: "OFFLINE",
            ticketId: scan.ticketId,
            qrToken: scan.qrToken,
            buyerId: scan.buyerId,
            eventId: scan.eventId,
            boughtAt: scan.boughtAt,
            manualOverride: scan.manualOverride,
            reason: scan.reason,
          })),
        }),
      });

      return payload.result;
    },
    onSuccess: (result) => {
      setLastSyncResult(result);

      const failedIds = new Set(
        result.results
          .filter((item) => item.status === "ERROR")
          .map((item) => item.clientScanId),
      );

      setOfflineQueue((previous) =>
        previous.filter((scan) => failedIds.has(scan.clientScanId)),
      );

      const successResults = result.results
        .map((item) => item.result)
        .filter((item): item is CheckInResultRecord => Boolean(item));

      if (successResults.length > 0) {
        setRecentResults((previous) => [...successResults, ...previous].slice(0, 20));
      }

      void metricsQuery.refetch();
      toast.success(`Offline sync processed ${result.processed} scans.`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Offline sync failed.");
    },
  });

  useEffect(() => {
    if (isOnline && offlineQueue.length > 0 && !syncMutation.isPending) {
      void syncMutation.mutateAsync().catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const metricsQuery = useQuery({
    queryKey: ["staff-checkin-metrics", eventId],
    queryFn: async () => {
      const payload = await requestJson<MetricsResponse>(
        `/api/events/${eventId}/checkin/metrics`,
        {
          method: "GET",
          cache: "no-store",
        },
      );

      return payload.metrics;
    },
    refetchInterval: isOnline ? 60_000 : false,
    refetchIntervalInBackground: false,
  });

  const statusCards = useMemo(() => {
    const totals = metricsQuery.data?.totals;

    return {
      accepted: totals?.accepted ?? 0,
      rejected: totals?.rejected ?? 0,
      duplicate: totals?.duplicate ?? 0,
    };
  }, [metricsQuery.data?.totals]);

  function enqueueScan(scan: OfflineQueuedScan) {
    setOfflineQueue((previous) => {
      if (previous.some((item) => item.clientScanId === scan.clientScanId)) {
        return previous;
      }

      return [scan, ...previous].slice(0, 500);
    });
  }

  const scanMutation = useMutation({
    mutationFn: async (input: {
      qrToken: string;
      gateId: string;
      ticketId?: string;
      buyerId?: string;
      eventId?: string;
      boughtAt?: string;
    }) => {
      const payload: OfflineQueuedScan = {
        clientScanId:
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `scan-${Date.now()}`,
        gateId: input.gateId,
        qrToken: input.qrToken,
        ticketId: input.ticketId,
        buyerId: input.buyerId,
        eventId: input.eventId,
        boughtAt: input.boughtAt,
        scannedAt: new Date().toISOString(),
        deviceId,
        manualOverride: false,
      };

      if (!isOnline) {
        enqueueScan(payload);
        return { queued: true as const };
      }

      try {
        const response = await requestJson<ScanResponse>(`/api/events/${eventId}/checkin`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            qrToken: input.qrToken,
            gateId: input.gateId,
            ticketId: input.ticketId,
            buyerId: input.buyerId,
            eventId: input.eventId,
            boughtAt: input.boughtAt,
            clientScanId: payload.clientScanId,
            deviceId,
          }),
        });

        return {
          queued: false as const,
          result: response.result,
        };
      } catch (error) {
        if (!navigator.onLine || error instanceof TypeError) {
          enqueueScan(payload);
          return { queued: true as const };
        }

        throw error;
      }
    },
    onSuccess: (result) => {
      if (result.queued) {
        toast.info("Scan queued for offline sync.");
        return;
      }

      if (
        result.result.status === "DUPLICATE" &&
        result.result.reason === "verification_in_progress"
      ) {
        toast.info("This QR is currently being verified by another scanner.");
      } else {
        toast.success(`Scan ${result.result.status.toLowerCase()}.`);
      }

      setRecentResults((previous) => [result.result, ...previous].slice(0, 20));
      void metricsQuery.refetch();
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Scan failed.");
    },
  });

  const manualMutation = useMutation({
    mutationFn: async (input: {
      gateId: string;
      reason: string;
      ticketId?: string;
      qrToken?: string;
    }) => {
      const payload: OfflineQueuedScan = {
        clientScanId:
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `manual-${Date.now()}`,
        gateId: input.gateId,
        ticketId: input.ticketId,
        qrToken: input.qrToken,
        reason: input.reason,
        scannedAt: new Date().toISOString(),
        deviceId,
        manualOverride: true,
      };

      if (!isOnline) {
        enqueueScan(payload);
        return { queued: true as const };
      }

      try {
        const response = await requestJson<ScanResponse>(
          `/api/events/${eventId}/checkin/manual`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              ticketId: input.ticketId,
              qrToken: input.qrToken,
              gateId: input.gateId,
              reason: input.reason,
              clientScanId: payload.clientScanId,
              deviceId,
            }),
          },
        );

        return {
          queued: false as const,
          result: response.result,
        };
      } catch (error) {
        if (!navigator.onLine || error instanceof TypeError) {
          enqueueScan(payload);
          return { queued: true as const };
        }

        throw error;
      }
    },
    onSuccess: (result) => {
      if (result.queued) {
        toast.info("Manual override queued for offline sync.");
        return;
      }

      setRecentResults((previous) => [result.result, ...previous].slice(0, 20));
      void metricsQuery.refetch();
      toast.success(`Manual check-in ${result.result.status.toLowerCase()}.`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Manual check-in failed.");
    },
  });

  const incidentMutation = useMutation({
    mutationFn: async (input: {
      gateId: string;
      severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
      message: string;
      occurredAt?: string;
    }) => {
      await requestJson<{ incident: { id: string } }>(
        `/api/events/${eventId}/checkin/incidents`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            gateId: input.gateId,
            severity: input.severity,
            message: input.message,
            occurredAt: input.occurredAt,
          }),
        },
      );
    },
    onSuccess: () => {
      toast.success("Incident logged.");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Incident logging failed.");
    },
  });

  return (
    <div className="space-y-6">
      {!isOnline ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            You are offline. New scans are stored locally on this device and will sync automatically when connectivity returns.
          </p>
        </div>
      ) : null}

      <Card>
        <CardHeader className="border-b border-[#E4E4DE] pb-4">
          <CardTitle>Check-In Command Center</CardTitle>
          <CardDescription>
            Live gate verification, manual override, and offline batch sync for {eventTitle}.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 pt-5 md:grid-cols-3">
          <div className="rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-3.5">
            <p className="text-xs font-medium text-[#575B66]">Accepted</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-emerald-700 tabular-nums">
              {statusCards.accepted}
            </p>
          </div>

          <div className="rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-3.5">
            <p className="text-xs font-medium text-[#575B66]">Rejected</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-rose-700 tabular-nums">
              {statusCards.rejected}
            </p>
          </div>

          <div className="rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-3.5">
            <p className="text-xs font-medium text-[#575B66]">Duplicate</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-amber-700 tabular-nums">
              {statusCards.duplicate}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <ScanTicketForm
          gates={gates}
          disabled={scanMutation.isPending}
          onSubmit={async (input) => {
            await scanMutation.mutateAsync(input);
          }}
        />

        <ManualCheckInForm
          gates={gates}
          disabled={manualMutation.isPending}
          onSubmit={async (input) => {
            await manualMutation.mutateAsync(input);
          }}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <IncidentLogForm
          gates={gates}
          disabled={incidentMutation.isPending}
          onSubmit={async (input) => {
            await incidentMutation.mutateAsync(input);
          }}
        />

        <OfflineSyncPanel
          queue={offlineQueue}
          syncing={syncMutation.isPending}
          isOnline={isOnline}
          lastSyncResult={lastSyncResult}
          onSync={async () => {
            if (offlineQueue.length === 0) {
              toast.info("No queued scans to sync.");
              return;
            }

            await syncMutation.mutateAsync();
          }}
          onClear={() => {
            setOfflineQueue([]);
            toast.info("Offline queue cleared.");
          }}
        />
      </div>

      <Card>
        <CardHeader className="border-b border-[#E4E4DE] pb-4">
          <CardTitle>Session Scan Feed</CardTitle>
          <CardDescription>
            Most recent check-in operations triggered on this scanner terminal.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          {recentResults.length === 0 ? (
            <p className="text-sm text-[#575B66]">No check-in operations triggered in this session yet.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {recentResults.map((result) => (
                <article
                  key={result.checkInEventId}
                  className="rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${statusBadgeClass(result.status)}`}
                    >
                      {result.status}
                    </span>
                    <span className="font-mono text-xs text-[#575B66] tabular-nums">
                      {new Date(result.scannedAt).toLocaleString()}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-1.5 text-xs text-[#575B66] sm:grid-cols-2">
                    <p>
                      Gate: <span className="font-mono font-medium text-[#0B0D11]">{result.gateId}</span>
                    </p>
                    <p>
                      Mode: <span className="font-mono font-medium text-[#0B0D11]">{result.mode}</span>
                    </p>
                    <p className="sm:col-span-2 truncate">
                      Ticket: <span className="font-mono font-medium text-[#0B0D11]">{result.ticketId}</span>
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

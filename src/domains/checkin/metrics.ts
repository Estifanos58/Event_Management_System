import { CheckInStatus } from "@prisma/client";
import { prisma } from "@/core/db/prisma";
import { env } from "@/core/env";
import { WS_CHANNELS, WS_EVENTS } from "@/core/ws/events";
import { publishWsChannelEvent } from "@/core/ws/publisher";
import type { CheckInMetrics, CheckInResult } from "@/domains/checkin/types";

export type CheckInStatusCounts = {
  accepted: number;
  rejected: number;
  duplicate: number;
};

export function createEmptyStatusCounts(): CheckInStatusCounts {
  return {
    accepted: 0,
    rejected: 0,
    duplicate: 0,
  };
}

export async function loadCheckInMetricsSnapshot(
  eventId: string,
): Promise<CheckInMetrics> {
  const [totalsGrouped, gateGrouped] = await Promise.all([
    prisma.checkInEvent.groupBy({
      by: ["status"],
      where: {
        eventId,
      },
      _count: {
        _all: true,
      },
    }),
    prisma.checkInEvent.groupBy({
      by: ["gateId", "status"],
      where: {
        eventId,
      },
      _count: {
        _all: true,
      },
    }),
  ]);

  const totals = createEmptyStatusCounts();

  for (const item of totalsGrouped) {
    if (item.status === CheckInStatus.ACCEPTED) {
      totals.accepted = item._count._all;
    } else if (item.status === CheckInStatus.REJECTED) {
      totals.rejected = item._count._all;
    } else if (item.status === CheckInStatus.DUPLICATE) {
      totals.duplicate = item._count._all;
    }
  }

  const gateMetricsMap = new Map<string, CheckInStatusCounts>();

  for (const item of gateGrouped) {
    const current = gateMetricsMap.get(item.gateId) ?? createEmptyStatusCounts();

    if (item.status === CheckInStatus.ACCEPTED) {
      current.accepted = item._count._all;
    } else if (item.status === CheckInStatus.REJECTED) {
      current.rejected = item._count._all;
    } else if (item.status === CheckInStatus.DUPLICATE) {
      current.duplicate = item._count._all;
    }

    gateMetricsMap.set(item.gateId, current);
  }

  return {
    eventId,
    generatedAt: new Date().toISOString(),
    totals,
    gates: Array.from(gateMetricsMap.entries())
      .map(([gateId, values]) => ({
        gateId,
        accepted: values.accepted,
        rejected: values.rejected,
        duplicate: values.duplicate,
      }))
      .sort((left, right) => left.gateId.localeCompare(right.gateId)),
  };
}

export async function publishCheckInRealtimeUpdates(
  eventId: string,
  gateId: string,
  result: CheckInResult,
) {
  try {
    const metrics = await loadCheckInMetricsSnapshot(eventId);
    const gateMetrics =
      metrics.gates.find((entry) => entry.gateId === gateId) ?? {
        gateId,
        accepted: 0,
        rejected: 0,
        duplicate: 0,
      };

    await Promise.allSettled([
      publishWsChannelEvent(WS_CHANNELS.eventCheckIn(eventId), {
        type: WS_EVENTS.CHECKIN_UPDATED,
        payload: {
          eventId,
          metrics,
          lastResult: {
            checkInEventId: result.checkInEventId,
            gateId: result.gateId,
            status: result.status,
            scannedAt: result.scannedAt.toISOString(),
          },
        },
      }),
      publishWsChannelEvent(WS_CHANNELS.eventGateLoad(eventId, gateId), {
        type: WS_EVENTS.GATE_LOAD_UPDATED,
        payload: {
          eventId,
          gateId,
          metrics: gateMetrics,
          lastResult: {
            checkInEventId: result.checkInEventId,
            status: result.status,
            scannedAt: result.scannedAt.toISOString(),
          },
        },
      }),
    ]);
  } catch (error) {
    console.warn("Failed to publish check-in realtime metrics.", {
      eventId,
      gateId,
      error: error instanceof Error ? error.message : "unknown",
    });
  }
}

export function buildWsServerUrl() {
  const appUrl = new URL(env.NEXT_PUBLIC_APP_URL);
  appUrl.protocol = appUrl.protocol === "https:" ? "wss:" : "ws:";
  appUrl.port = String(env.WS_PORT);
  appUrl.pathname = "/ws";
  appUrl.search = "";

  return appUrl.toString();
}

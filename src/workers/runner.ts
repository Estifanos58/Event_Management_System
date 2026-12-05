import "../core/env-load";

import { prisma } from "../core/db/prisma";
import { env } from "../core/env";
import { withObservabilityContext } from "../core/observability/context";
import { logError, logInfo, logWarn } from "../core/observability/logger";
import { withTraceSpan } from "../core/observability/tracing";
import { runOperationalAlertSweep } from "../core/ops/alerts";
import {
  acquireDistributedLock,
  redis,
  releaseDistributedLock,
  renewDistributedLock,
} from "../core/redis/client";
import { runComplianceMaintenance } from "../domains/compliance/service";
import { runIntegrationsMaintenance } from "../domains/integrations/service";
import { runNotificationsMaintenance } from "../domains/notifications/service";
import { reconcilePendingRefunds } from "../domains/payments/service";
import { runTicketingMaintenance } from "../domains/ticketing/service";

logInfo("worker.bootstrap.complete", {
  redisConfigured: Boolean(env.REDIS_URL),
});

let tickInProgress = false;
let shuttingDown = false;
let activeTickPromise: Promise<void> | null = null;
const WORKER_TICK_LOCK_KEY = "events:worker:tick:lock";
const WORKER_TICK_LOCK_TTL_MS = 55_000;
const WORKER_LOCK_RENEW_INTERVAL_MS = 20_000;

async function runWorkerTick() {
  if (shuttingDown) {
    return;
  }

  if (tickInProgress) {
    logInfo("worker.tick.skipped", {
      reason: "tick_already_in_progress",
    });
    return;
  }

  tickInProgress = true;
  const heartbeatAt = new Date().toISOString();
  const correlationId = `worker-${heartbeatAt}`;
  let distributedLockToken: string | null = null;
  let leaseRenewalTimer: NodeJS.Timeout | null = null;

  const executeTick = async () => {
    try {
      distributedLockToken = await acquireDistributedLock(
        WORKER_TICK_LOCK_KEY,
        WORKER_TICK_LOCK_TTL_MS,
      );

      if (!distributedLockToken) {
        logInfo("worker.tick.skipped", {
          reason: "distributed_lock_held_by_another_worker",
        });
        return;
      }

      leaseRenewalTimer = setInterval(() => {
        if (!distributedLockToken || shuttingDown) {
          return;
        }
        void renewDistributedLock(
          WORKER_TICK_LOCK_KEY,
          distributedLockToken,
          WORKER_TICK_LOCK_TTL_MS,
        ).then((renewed) => {
          if (!renewed) {
            logWarn("worker.lock.renewal_failed", {
              lockKey: WORKER_TICK_LOCK_KEY,
            });
          }
        });
      }, WORKER_LOCK_RENEW_INTERVAL_MS);
      leaseRenewalTimer.unref?.();

      await withObservabilityContext(
        {
          correlationId,
          traceId: correlationId,
          route: "worker.tick",
          method: "WORKER",
          actorId: "system",
          tenantScope: {
            type: "PLATFORM",
            id: "platform",
          },
        },
        async () => {
          logInfo("worker.heartbeat", {
            heartbeatAt,
          });

          try {
            await withTraceSpan("worker.tick", async () => {
              const integrationsResult = await runIntegrationsMaintenance();
              const notificationsResult = await runNotificationsMaintenance();
              const refundReconciliationResult = await reconcilePendingRefunds();
              const ticketingResult = await runTicketingMaintenance();
              const complianceResult = await runComplianceMaintenance();
              const operationalResult = await runOperationalAlertSweep();

              if (integrationsResult.processed > 0 || integrationsResult.purged > 0) {
                logInfo("worker.integrations.maintenance", integrationsResult);
              }

              if (
                notificationsResult.processed > 0 ||
                notificationsResult.queuedReminders > 0
              ) {
                logInfo("worker.notifications.maintenance", notificationsResult);
              }

              if (refundReconciliationResult.checked > 0) {
                logInfo("worker.refunds.reconciliation", refundReconciliationResult);
              }

              if (
                ticketingResult.expiredReservations > 0 ||
                ticketingResult.promotedWaitlistEntries > 0 ||
                ticketingResult.expiredTransfers > 0 ||
                ticketingResult.expiredWaitlistClaims > 0 ||
                ticketingResult.reconciledPaymentAttempts > 0 ||
                ticketingResult.cancelledProviderTransactions > 0 ||
                ticketingResult.rotatedLegacyQrTokens > 0
              ) {
                logInfo("worker.ticketing.maintenance", ticketingResult);
              }

              if (
                complianceResult.expiredExports > 0 ||
                complianceResult.purgedExports > 0 ||
                complianceResult.redactedInboundPayloads > 0 ||
                complianceResult.prunedNotificationDeliveries > 0 ||
                complianceResult.completedDeletionRequests > 0 ||
                complianceResult.rejectedDeletionRequests > 0
              ) {
                logInfo("worker.compliance.maintenance", complianceResult);
              }

              if (operationalResult.emittedAlerts.length > 0) {
                logInfo("worker.ops.alerts.emitted", {
                  count: operationalResult.emittedAlerts.length,
                  alerts: operationalResult.emittedAlerts.map((alert) => ({
                    code: alert.code,
                    severity: alert.severity,
                  })),
                });
              }
            });
          } catch (error) {
            logError("worker.maintenance.failed", {
              error: error instanceof Error ? error.message : "unknown",
            });
          }
        },
      );
    } finally {
      if (leaseRenewalTimer) {
        clearInterval(leaseRenewalTimer);
      }
      if (distributedLockToken) {
        await releaseDistributedLock(WORKER_TICK_LOCK_KEY, distributedLockToken).catch(
          () => undefined,
        );
      }
      tickInProgress = false;
      activeTickPromise = null;
    }
  };

  activeTickPromise = executeTick();
  await activeTickPromise;
}

void runWorkerTick();

const intervalId = setInterval(() => {
  void runWorkerTick();
}, 60_000);

async function shutdownWorker(signal: "SIGTERM" | "SIGINT") {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  clearInterval(intervalId);
  logInfo("worker.shutdown.initiated", { signal });

  if (activeTickPromise) {
    await Promise.race([
      activeTickPromise,
      new Promise<void>((resolve) => setTimeout(resolve, 15_000)),
    ]);
  }

  await Promise.allSettled([redis.quit(), prisma.$disconnect()]);
  logInfo("worker.shutdown.complete", { signal });
  process.exit(0);
}

process.on("SIGTERM", () => {
  void shutdownWorker("SIGTERM");
});

process.on("SIGINT", () => {
  void shutdownWorker("SIGINT");
});

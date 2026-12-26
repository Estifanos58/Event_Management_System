import { withObservabilityContext } from "@/core/observability/context";
import { logError, logInfo, logWarn } from "@/core/observability/logger";
import { withTraceSpan } from "@/core/observability/tracing";
import { runOperationalAlertSweep } from "@/core/ops/alerts";
import {
  acquireDistributedLock,
  redis,
  releaseDistributedLock,
  renewDistributedLock,
  type RedisClientLike,
} from "@/core/redis/client";
import { runComplianceMaintenance } from "@/domains/compliance/service";
import {
  purgeExpiredWebhookReplayWindow,
  runIntegrationsMaintenance,
} from "@/domains/integrations/service";
import { runNotificationsMaintenance } from "@/domains/notifications/service";
import { reconcilePendingRefunds } from "@/domains/payments/service";
import { runTicketingMaintenance } from "@/domains/ticketing/service";

export const WORKER_TASKS = [
  "all",
  "ticketing",
  "ticketing-expire",
  "integrations",
  "notifications",
  "notifications-deliver",
  "refunds",
  "compliance",
  "ops",
] as const;

export type WorkerTaskName = (typeof WORKER_TASKS)[number];

export const DEFAULT_LOCK_TTL_MS = 5 * 60_000;
export const DEFAULT_LOCK_RENEW_INTERVAL_MS = 60_000;

export function isWorkerTaskName(value: string): value is WorkerTaskName {
  return (WORKER_TASKS as readonly string[]).includes(value);
}

export function getWorkerTaskLockKey(task: WorkerTaskName): string {
  return `events:worker:${task}:lock`;
}

export type WorkerTaskRunResult = {
  task: WorkerTaskName;
  status: "completed" | "skipped";
  reason?: string;
  durationMs: number;
  summary?: Record<string, unknown>;
};

export async function executeWorkerTask(
  task: WorkerTaskName,
  options?: {
    lockTtlMs?: number;
    lockRenewIntervalMs?: number;
    isShuttingDown?: () => boolean;
    redisClient?: RedisClientLike;
  },
): Promise<WorkerTaskRunResult> {
  const startedAt = Date.now();
  const lockKey = getWorkerTaskLockKey(task);
  const lockTtlMs = options?.lockTtlMs ?? DEFAULT_LOCK_TTL_MS;
  const lockRenewIntervalMs =
    options?.lockRenewIntervalMs ?? DEFAULT_LOCK_RENEW_INTERVAL_MS;
  const isShuttingDown = options?.isShuttingDown ?? (() => false);
  const lockClient = options?.redisClient ?? redis;

  if (isShuttingDown()) {
    return {
      task,
      status: "skipped",
      reason: "shutting_down",
      durationMs: Date.now() - startedAt,
    };
  }

  let distributedLockToken: string | null = null;
  let leaseRenewalTimer: NodeJS.Timeout | null = null;

  try {
    distributedLockToken = await acquireDistributedLock(lockKey, lockTtlMs, lockClient);

    if (!distributedLockToken) {
      logInfo("worker.task.skipped", {
        task,
        reason: "distributed_lock_held_by_another_worker",
      });
      return {
        task,
        status: "skipped",
        reason: "distributed_lock_held_by_another_worker",
        durationMs: Date.now() - startedAt,
      };
    }

    leaseRenewalTimer = setInterval(() => {
      if (!distributedLockToken || isShuttingDown()) {
        return;
      }
      void renewDistributedLock(lockKey, distributedLockToken, lockTtlMs, lockClient).then(
        (renewed) => {
          if (!renewed) {
            logWarn("worker.lock.renewal_failed", { lockKey, task });
          }
        },
      );
    }, lockRenewIntervalMs);
    leaseRenewalTimer.unref?.();

    const correlationId = `worker-${task}-${new Date(startedAt).toISOString()}`;

    const summary = await withObservabilityContext(
      {
        correlationId,
        traceId: correlationId,
        route: `worker.${task}`,
        method: "WORKER",
        actorId: "system",
        tenantScope: {
          type: "PLATFORM",
          id: "platform",
        },
      },
      async () =>
        withTraceSpan(`worker.${task}`, async () => {
          const resultSummary: Record<string, unknown> = {};

          if (task === "integrations" || task === "all") {
            const integrationsResult = await runIntegrationsMaintenance(undefined, {
              includePurge: false,
            });
            resultSummary.integrations = integrationsResult;
            if (integrationsResult.processed > 0) {
              logInfo("worker.integrations.maintenance", integrationsResult);
            }
          }

          if (
            task === "notifications" ||
            task === "notifications-deliver" ||
            task === "all"
          ) {
            const notificationsResult = await runNotificationsMaintenance(undefined, {
              includeReminders: task !== "notifications-deliver",
            });
            resultSummary.notifications = notificationsResult;
            if (
              notificationsResult.processed > 0 ||
              notificationsResult.queuedReminders > 0
            ) {
              logInfo("worker.notifications.maintenance", notificationsResult);
            }
          }

          if (task === "refunds" || task === "all") {
            const refundReconciliationResult = await reconcilePendingRefunds(100, {
              minAgeMs: 2 * 60_000,
            });
            resultSummary.refunds = refundReconciliationResult;
            if (refundReconciliationResult.checked > 0) {
              logInfo("worker.refunds.reconciliation", refundReconciliationResult);
            }
          }

          if (task === "ticketing" || task === "ticketing-expire" || task === "all") {
            const ticketingResult = await runTicketingMaintenance(undefined, {
              runExpiration: true,
              runPaymentReconciliation: task !== "ticketing-expire",
              runLegacyQrRotation: false,
              reconcileMinAgeMs: 2 * 60_000,
            });
            resultSummary.ticketing = ticketingResult;
            if (
              ticketingResult.expiredReservations > 0 ||
              ticketingResult.promotedWaitlistEntries > 0 ||
              ticketingResult.expiredTransfers > 0 ||
              ticketingResult.expiredWaitlistClaims > 0 ||
              ticketingResult.reconciledPaymentAttempts > 0 ||
              ticketingResult.cancelledProviderTransactions > 0
            ) {
              logInfo("worker.ticketing.maintenance", ticketingResult);
            }
          }

          if (task === "compliance" || task === "all") {
            const complianceResult = await runComplianceMaintenance();
            const purgedWebhookReplayEvents = await purgeExpiredWebhookReplayWindow();
            resultSummary.compliance = {
              ...complianceResult,
              purgedWebhookReplayEvents,
            };
            if (
              complianceResult.expiredExports > 0 ||
              complianceResult.purgedExports > 0 ||
              complianceResult.redactedInboundPayloads > 0 ||
              complianceResult.prunedNotificationDeliveries > 0 ||
              complianceResult.completedDeletionRequests > 0 ||
              complianceResult.rejectedDeletionRequests > 0 ||
              purgedWebhookReplayEvents > 0
            ) {
              logInfo("worker.compliance.maintenance", {
                ...complianceResult,
                purgedWebhookReplayEvents,
              });
            }
          }

          if (task === "ops" || task === "all") {
            const operationalResult = await runOperationalAlertSweep({
              includeInventoryDrift: true,
            });
            resultSummary.ops = {
              emittedAlerts: operationalResult.emittedAlerts.length,
              suppressedAlerts: operationalResult.suppressedAlerts.length,
              driftViolationCount:
                operationalResult.snapshot.inventory.driftViolationCount,
              stuckOrderCount: operationalResult.snapshot.ticketing.stuckOrderCount,
              pendingWebhookBacklogCount:
                operationalResult.snapshot.webhooks.pendingBacklogCount,
            };
            if (operationalResult.emittedAlerts.length > 0) {
              logInfo("worker.ops.alerts.emitted", {
                count: operationalResult.emittedAlerts.length,
                alerts: operationalResult.emittedAlerts.map((alert) => ({
                  code: alert.code,
                  severity: alert.severity,
                })),
              });
            }
          }

          return resultSummary;
        }),
    );

    return {
      task,
      status: "completed",
      durationMs: Date.now() - startedAt,
      summary,
    };
  } catch (error) {
    logError("worker.maintenance.failed", {
      task,
      error: error instanceof Error ? error.message : "unknown",
    });
    throw error;
  } finally {
    if (leaseRenewalTimer) {
      clearInterval(leaseRenewalTimer);
    }
    if (distributedLockToken) {
      await releaseDistributedLock(lockKey, distributedLockToken, lockClient).catch(
        () => undefined,
      );
    }
  }
}

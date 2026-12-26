import assert from "node:assert/strict";
import test from "node:test";
import { buildEffectiveDatabaseUrl } from "@/core/db/prisma";
import {
  InMemoryRedis,
  acquireDistributedLock,
  releaseDistributedLock,
} from "@/core/redis/client";
import { getChannelStats, publishToChannel } from "@/core/ws/hub";
import { WS_CHANNELS, WS_EVENTS } from "@/core/ws/events";
import {
  WORKER_TASKS,
  executeWorkerTask,
  getWorkerTaskLockKey,
  isWorkerTaskName,
} from "@/workers/tasks";

test("buildEffectiveDatabaseUrl adds Neon pgbouncer and pool defaults without clobbering existing params", () => {
  const neonPooled = "postgresql://user:pass@ep-cool-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require";
  const result = new URL(buildEffectiveDatabaseUrl(neonPooled));

  assert.equal(result.searchParams.get("sslmode"), "require");
  assert.equal(result.searchParams.get("pgbouncer"), "true");
  assert.equal(result.searchParams.get("connection_limit"), "5");
  assert.equal(result.searchParams.get("pool_timeout"), "20");
  assert.equal(result.searchParams.get("connect_timeout"), "15");

  const customParams =
    "postgresql://user:pass@ep-cool-pooler.us-east-2.aws.neon.tech/neondb?connection_limit=12&pool_timeout=30&pgbouncer=true";
  const preserved = new URL(buildEffectiveDatabaseUrl(customParams));

  assert.equal(preserved.searchParams.get("connection_limit"), "12");
  assert.equal(preserved.searchParams.get("pool_timeout"), "30");
  assert.equal(preserved.searchParams.get("pgbouncer"), "true");

  const nonNeon = "postgresql://postgres:postgres@localhost:5432/app";
  const nonNeonUrl = new URL(buildEffectiveDatabaseUrl(nonNeon));
  assert.equal(nonNeonUrl.searchParams.has("pgbouncer"), false);
  assert.equal(nonNeonUrl.searchParams.get("connection_limit"), "5");
});

test("worker task registry isolates distributed lock keys and validates task names", () => {
  assert.equal(isWorkerTaskName("ticketing"), true);
  assert.equal(isWorkerTaskName("notifications"), true);
  assert.equal(isWorkerTaskName("integrations"), true);
  assert.equal(isWorkerTaskName("refunds"), true);
  assert.equal(isWorkerTaskName("compliance"), true);
  assert.equal(isWorkerTaskName("ops"), true);
  assert.equal(isWorkerTaskName("all"), true);
  assert.equal(isWorkerTaskName("unknown-task"), false);

  const lockKeys = new Set(WORKER_TASKS.map((task) => getWorkerTaskLockKey(task)));
  assert.equal(lockKeys.size, WORKER_TASKS.length);
  assert.equal(getWorkerTaskLockKey("ticketing"), "events:worker:ticketing:lock");
});

test("executeWorkerTask skips when distributed lock is already held by another worker", async () => {
  const lockClient = new InMemoryRedis();
  const lockKey = getWorkerTaskLockKey("ops");
  const heldToken = await acquireDistributedLock(lockKey, 10_000, lockClient);
  assert.ok(heldToken, "Expected test lock acquisition to succeed");

  try {
    const result = await executeWorkerTask("ops", { redisClient: lockClient });
    assert.equal(result.status, "skipped");
    assert.equal(result.reason, "distributed_lock_held_by_another_worker");
  } finally {
    await releaseDistributedLock(lockKey, heldToken, lockClient);
  }
});

test("executeWorkerTask skips immediately when shutting down", async () => {
  const result = await executeWorkerTask("ticketing", {
    isShuttingDown: () => true,
  });
  assert.equal(result.status, "skipped");
  assert.equal(result.reason, "shutting_down");
});

test("WebSocket hub stays empty and publishToChannel is a no-op when no clients are subscribed", () => {
  assert.deepEqual(getChannelStats(), {});
  assert.doesNotThrow(() => {
    publishToChannel(WS_CHANNELS.SYSTEM, {
      type: WS_EVENTS.SYSTEM_PONG,
      payload: { timestamp: new Date().toISOString() },
    });
  });
});

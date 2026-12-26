import "../core/env-load";

import { prisma } from "../core/db/prisma";
import { env } from "../core/env";
import { logError, logInfo } from "../core/observability/logger";
import { redis } from "../core/redis/client";
import {
  WORKER_TASKS,
  executeWorkerTask,
  isWorkerTaskName,
  type WorkerTaskName,
} from "./tasks";

let shuttingDown = false;
let activeRunPromise: Promise<unknown> | null = null;

function parseCliArgs(argv: string[]): { task: WorkerTaskName; mode: "once" | "loop"; intervalMs: number } {
  const taskArg = argv.find((arg) => arg.startsWith("--task="));
  const rawTask = taskArg ? taskArg.slice("--task=".length).trim() : "all";

  if (!isWorkerTaskName(rawTask)) {
    throw new Error(
      `Invalid --task="${rawTask}". Valid tasks: ${WORKER_TASKS.join(", ")}.`,
    );
  }

  const loopEnabled = argv.includes("--loop") || process.env.WORKER_MODE === "loop";
  const intervalArg = argv.find((arg) => arg.startsWith("--interval-ms="));
  const rawInterval = intervalArg
    ? Number(intervalArg.slice("--interval-ms=".length))
    : Number(process.env.WORKER_LOOP_INTERVAL_MS ?? 300_000);
  const intervalMs =
    Number.isFinite(rawInterval) && rawInterval >= 10_000 ? rawInterval : 300_000;

  return {
    task: rawTask,
    mode: loopEnabled ? "loop" : "once",
    intervalMs,
  };
}

async function disconnectClients() {
  await Promise.allSettled([
    redis.status !== "wait" && redis.status !== "end" ? redis.quit() : Promise.resolve(),
    prisma.$disconnect(),
  ]);
}

async function shutdown(signal: "SIGTERM" | "SIGINT", exitCode = 0) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  logInfo("worker.shutdown.initiated", { signal });

  if (activeRunPromise) {
    await Promise.race([
      activeRunPromise,
      new Promise<void>((resolve) => setTimeout(resolve, 15_000)),
    ]);
  }

  await disconnectClients();
  logInfo("worker.shutdown.complete", { signal, exitCode });
  process.exit(exitCode);
}

process.on("SIGTERM", () => {
  void shutdown("SIGTERM", 0);
});

process.on("SIGINT", () => {
  void shutdown("SIGINT", 0);
});

async function main() {
  const { task, mode, intervalMs } = parseCliArgs(process.argv.slice(2));

  logInfo("worker.bootstrap.complete", {
    task,
    mode,
    redisConfigured: Boolean(env.REDIS_URL),
  });

  if (mode === "once") {
    activeRunPromise = executeWorkerTask(task, {
      isShuttingDown: () => shuttingDown,
    });
    const result = await activeRunPromise;
    activeRunPromise = null;

    logInfo("worker.oneshot.complete", {
      result,
    });

    await disconnectClients();
    process.exit(0);
    return;
  }

  // Optional opt-in loop mode for local development only (--loop / WORKER_MODE=loop).
  // Defaults to 5 minutes instead of 60 seconds to avoid unnecessary database wakeups.
  const runIteration = async () => {
    if (shuttingDown || activeRunPromise) {
      return;
    }
    activeRunPromise = executeWorkerTask(task, {
      isShuttingDown: () => shuttingDown,
    }).catch((error) => {
      logError("worker.loop.iteration_failed", {
        task,
        error: error instanceof Error ? error.message : "unknown",
      });
    });
    await activeRunPromise;
    activeRunPromise = null;
  };

  await runIteration();
  const intervalId = setInterval(() => {
    void runIteration();
  }, intervalMs);

  // Clean up timer on shutdown
  process.once("SIGTERM", () => clearInterval(intervalId));
  process.once("SIGINT", () => clearInterval(intervalId));
}

main().catch(async (error) => {
  logError("worker.fatal", {
    error: error instanceof Error ? error.message : "unknown",
  });
  await disconnectClients();
  process.exit(1);
});

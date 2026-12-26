import crypto from "node:crypto";
import { env } from "@/core/env";
import { runApiWithObservability } from "@/core/observability/http";
import {
  WORKER_TASKS,
  executeWorkerTask,
  isWorkerTaskName,
} from "@/workers/tasks";

function extractProvidedSecret(request: Request): string | null {
  const headerSecret = request.headers.get("x-cron-secret")?.trim();
  if (headerSecret) {
    return headerSecret;
  }

  const authHeader = request.headers.get("authorization")?.trim();
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      return token;
    }
  }

  return null;
}

function secretsMatch(expected: string, provided: string): boolean {
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function POST(request: Request) {
  return runApiWithObservability(request, "internal.maintenance.post", async () => {
    const expectedSecret = env.CRON_SECRET?.trim();
    if (!expectedSecret) {
      return Response.json(
        {
          error: "Scheduled maintenance endpoint is disabled (CRON_SECRET not configured).",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    const providedSecret = extractProvidedSecret(request);
    if (!providedSecret || !secretsMatch(expectedSecret, providedSecret)) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const url = new URL(request.url);
    const requestedTask = url.searchParams.get("task")?.trim() || "all";

    if (!isWorkerTaskName(requestedTask)) {
      return Response.json(
        {
          error: `Invalid task "${requestedTask}".`,
          validTasks: WORKER_TASKS,
        },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    try {
      const result = await executeWorkerTask(requestedTask);
      return Response.json(result, {
        status: result.status === "skipped" ? 202 : 200,
        headers: { "Cache-Control": "no-store" },
      });
    } catch (error) {
      return Response.json(
        {
          task: requestedTask,
          status: "failed",
          error: error instanceof Error ? error.message : "Maintenance execution failed.",
        },
        { status: 500, headers: { "Cache-Control": "no-store" } },
      );
    }
  });
}

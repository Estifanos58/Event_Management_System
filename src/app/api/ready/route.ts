import { prisma } from "@/core/db/prisma";
import { pingRedis } from "@/core/redis/client";

export async function GET() {
  const databaseConfigured = Boolean(process.env.DATABASE_URL?.trim());
  const redisConfigured = Boolean(process.env.REDIS_URL?.trim());

  let dbOk = false;
  let dbError: string | undefined;

  if (databaseConfigured) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch (error) {
      dbError = error instanceof Error ? error.message : "Database ping failed";
    }
  } else {
    dbOk = process.env.NODE_ENV !== "production";
    if (!dbOk) {
      dbError = "DATABASE_URL is not configured";
    }
  }

  const redisCheck = await pingRedis();
  const redisOk =
    process.env.NODE_ENV === "production"
      ? redisConfigured && redisCheck.ok && redisCheck.mode === "redis"
      : redisCheck.ok;

  const ready = dbOk && redisOk;

  return Response.json(
    {
      status: ready ? "ready" : "not_ready",
      timestamp: new Date().toISOString(),
      checks: {
        database: {
          ok: dbOk,
          mode: databaseConfigured ? "postgres" : "unconfigured",
          ...(dbError ? { error: dbError } : {}),
        },
        redis: {
          ok: redisOk,
          mode: redisCheck.mode,
          configured: redisConfigured,
          ...(redisCheck.error ? { error: redisCheck.error } : {}),
        },
      },
    },
    {
      status: ready ? 200 : 503,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

import { PrismaClient } from "@prisma/client";
import { loadLocalEnvFiles } from "@/core/env-load";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaMode?: "live" | "mock";
  prismaSchemaReadyPromise?: Promise<void> | null;
};

async function ensureAdditiveSchemaReady(rawClient: PrismaClient): Promise<void> {
  if (globalForPrisma.prismaSchemaReadyPromise) {
    return globalForPrisma.prismaSchemaReadyPromise;
  }

  const run = async () => {
    const checkRows = await rawClient.$queryRawUnsafe<
      Array<{
        has_event_category: boolean;
        has_notif_lock: boolean;
        has_webhook_lock: boolean;
        has_payment_idx: boolean;
      }>
    >(`
      SELECT
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'Event' AND column_name = 'category'
        ) AS has_event_category,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'NotificationDelivery' AND column_name = 'lockedAt'
        ) AS has_notif_lock,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'WebhookOutboxEvent' AND column_name = 'lockedAt'
        ) AS has_webhook_lock,
        EXISTS (
          SELECT 1 FROM pg_indexes
          WHERE schemaname = current_schema() AND indexname = 'PaymentAttempt_one_active_per_order_idx'
        ) AS has_payment_idx
    `);

    const status = checkRows[0];
    if (
      status &&
      status.has_event_category &&
      status.has_notif_lock &&
      status.has_webhook_lock &&
      status.has_payment_idx
    ) {
      return;
    }

    if (!status?.has_event_category) {
      await rawClient.$executeRawUnsafe(
        `ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS "category" TEXT;`,
      );
      await rawClient.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS "Event_category_idx" ON "Event"("category");`,
      );
    }

    if (!status?.has_notif_lock) {
      await rawClient.$executeRawUnsafe(
        `ALTER TABLE "NotificationDelivery" ADD COLUMN IF NOT EXISTS "lockedAt" TIMESTAMP(3), ADD COLUMN IF NOT EXISTS "lockedBy" TEXT;`,
      );
      await rawClient.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS "NotificationDelivery_status_lockedAt_nextAttemptAt_idx" ON "NotificationDelivery"("status", "lockedAt", "nextAttemptAt");`,
      );
    }

    if (!status?.has_webhook_lock) {
      await rawClient.$executeRawUnsafe(
        `ALTER TABLE "WebhookOutboxEvent" ADD COLUMN IF NOT EXISTS "lockedAt" TIMESTAMP(3), ADD COLUMN IF NOT EXISTS "lockedBy" TEXT;`,
      );
      await rawClient.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS "WebhookOutboxEvent_status_lockedAt_nextAttemptAt_idx" ON "WebhookOutboxEvent"("status", "lockedAt", "nextAttemptAt");`,
      );
    }

    if (!status?.has_payment_idx) {
      try {
        await rawClient.$executeRawUnsafe(
          `CREATE UNIQUE INDEX IF NOT EXISTS "PaymentAttempt_one_active_per_order_idx" ON "PaymentAttempt"("orderId") WHERE "status" IN ('INITIATED', 'PROCESSING', 'REQUIRES_ACTION', 'AUTHORIZED');`,
        );
      } catch (indexError) {
        console.warn(
          "[Prisma] Could not create PaymentAttempt_one_active_per_order_idx:",
          indexError instanceof Error ? indexError.message : indexError,
        );
      }
    }
  };

  const promise = run().catch((error) => {
    globalForPrisma.prismaSchemaReadyPromise = null;
    console.warn(
      "[Prisma] Additive schema check failed:",
      error instanceof Error ? error.message : error,
    );
  });

  globalForPrisma.prismaSchemaReadyPromise = promise;
  return promise;
}

function createMockPrismaClient(): PrismaClient {
  console.warn("[AI Studio] Database not connected — using in-memory no-op mock");

  const emptyDelegate = {
    findMany: async () => [],
    findFirst: async () => null,
    findFirstOrThrow: async () => null,
    findUnique: async () => null,
    findUniqueOrThrow: async () => null,
    count: async () => 0,
    groupBy: async () => [],
    aggregate: async () => ({
      _count: { _all: 0 },
      _sum: {},
      _avg: {},
      _min: {},
      _max: {},
    }),
    create: async (args?: { data?: unknown }) => args?.data ?? {},
    createMany: async () => ({ count: 0 }),
    update: async (args?: { data?: unknown }) => args?.data ?? {},
    updateMany: async () => ({ count: 0 }),
    upsert: async (args?: { create?: unknown }) => args?.create ?? {},
    delete: async () => ({}),
    deleteMany: async () => ({ count: 0 }),
  };

  const proxy: PrismaClient = new Proxy({} as PrismaClient, {
    get(_target, prop) {
      if (prop === "$transaction") {
        return async (arg: unknown) => {
          if (typeof arg === "function") {
            return (arg as (tx: PrismaClient) => unknown)(proxy);
          }
          if (Array.isArray(arg)) {
            return Promise.all(arg);
          }
          return [];
        };
      }
      if (prop === "$queryRaw" || prop === "$queryRawUnsafe") {
        return async () => [];
      }
      if (prop === "$executeRaw" || prop === "$executeRawUnsafe") {
        return async () => 0;
      }
      if (prop === "$connect" || prop === "$disconnect") {
        return async () => undefined;
      }
      if (prop === "then") {
        return undefined;
      }
      return emptyDelegate;
    },
  });

  return proxy;
}

function initPrismaClient(): { client: PrismaClient; mode: "live" | "mock" } {
  loadLocalEnvFiles();
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (!databaseUrl) {
    return {
      client: createMockPrismaClient(),
      mode: "mock",
    };
  }

  try {
    const rawClient = new PrismaClient({
      log:
        process.env.NODE_ENV === "development"
          ? ["query", "warn", "error"]
          : ["error"],
    });

    const extendedClient = rawClient.$extends({
      query: {
        $allModels: {
          async $allOperations({ args, query }) {
            await ensureAdditiveSchemaReady(rawClient);
            return query(args);
          },
        },
      },
    }) as unknown as PrismaClient;

    return {
      client: extendedClient,
      mode: "live",
    };
  } catch (error) {
    console.error(
      "[Prisma] Failed to initialize PrismaClient:",
      error instanceof Error ? error.message : error,
    );
    return {
      client: createMockPrismaClient(),
      mode: "mock",
    };
  }
}

function getOrCreatePrismaClient(): PrismaClient {
  loadLocalEnvFiles();
  const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

  if (globalForPrisma.prisma) {
    if (globalForPrisma.prismaMode === "live" || !hasDatabaseUrl) {
      return globalForPrisma.prisma;
    }
  }

  const initialized = initPrismaClient();
  if (process.env.NODE_ENV !== "production" || initialized.mode === "live") {
    globalForPrisma.prisma = initialized.client;
    globalForPrisma.prismaMode = initialized.mode;
  }

  return initialized.client;
}

export const prisma: PrismaClient = getOrCreatePrismaClient();

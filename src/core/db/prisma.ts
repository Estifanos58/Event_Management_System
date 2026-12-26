import { PrismaClient } from "@prisma/client";
import { loadLocalEnvFiles } from "@/core/env-load";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaMode?: "live" | "mock";
};

export function isProductionRuntimeWithoutBuild(): boolean {
  const isNextBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
  const isTestRunner = process.argv.some((arg) => arg.includes("--test"));
  return process.env.NODE_ENV === "production" && !isNextBuildPhase && !isTestRunner;
}

function createMockPrismaClient(): PrismaClient {
  console.warn("[Prisma] Database not connected — using non-production in-memory no-op mock.");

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

export function buildEffectiveDatabaseUrl(databaseUrl: string): string {
  try {
    const parsed = new URL(databaseUrl);
    if (!parsed.protocol.startsWith("postgres")) {
      return databaseUrl;
    }

    const isNeonPooled = parsed.hostname.includes("-pooler.");
    if (isNeonPooled && !parsed.searchParams.has("pgbouncer")) {
      parsed.searchParams.set("pgbouncer", "true");
    }

    if (!parsed.searchParams.has("connection_limit")) {
      const defaultLimit = process.env.PRISMA_CONNECTION_LIMIT?.trim() || "5";
      parsed.searchParams.set("connection_limit", defaultLimit);
    }

    if (!parsed.searchParams.has("pool_timeout")) {
      const defaultTimeout = process.env.PRISMA_POOL_TIMEOUT?.trim() || "20";
      parsed.searchParams.set("pool_timeout", defaultTimeout);
    }

    if (!parsed.searchParams.has("connect_timeout")) {
      parsed.searchParams.set("connect_timeout", "15");
    }

    return parsed.toString();
  } catch {
    return databaseUrl;
  }
}

export function initPrismaClientForEnv(
  databaseUrlInput?: string,
  productionRuntime = isProductionRuntimeWithoutBuild(),
): { client: PrismaClient; mode: "live" | "mock" } {
  const databaseUrl = databaseUrlInput?.trim();

  if (!databaseUrl) {
    if (productionRuntime) {
      throw new Error(
        "DATABASE_URL is required in production runtime; refusing mock Prisma fallback.",
      );
    }

    return {
      client: createMockPrismaClient(),
      mode: "mock",
    };
  }

  try {
    const effectiveUrl = buildEffectiveDatabaseUrl(databaseUrl);
    const client = new PrismaClient({
      datasources: {
        db: {
          url: effectiveUrl,
        },
      },
      log:
        process.env.NODE_ENV === "development"
          ? ["warn", "error"]
          : ["error"],
    });

    return {
      client,
      mode: "live",
    };
  } catch (error) {
    console.error(
      "[Prisma] Failed to initialize PrismaClient:",
      error instanceof Error ? error.message : error,
    );

    if (productionRuntime) {
      throw error instanceof Error
        ? error
        : new Error("Failed to initialize PrismaClient in production runtime.");
    }

    return {
      client: createMockPrismaClient(),
      mode: "mock",
    };
  }
}

function getOrCreatePrismaClient(): PrismaClient {
  loadLocalEnvFiles();
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (globalForPrisma.prisma) {
    if (globalForPrisma.prismaMode === "live" || !databaseUrl) {
      return globalForPrisma.prisma;
    }
  }

  const initialized = initPrismaClientForEnv(databaseUrl);
  if (process.env.NODE_ENV !== "production" || initialized.mode === "live") {
    globalForPrisma.prisma = initialized.client;
    globalForPrisma.prismaMode = initialized.mode;
  }

  return initialized.client;
}

export function getPrismaConnectionMode(): "live" | "mock" {
  return globalForPrisma.prismaMode ?? (process.env.DATABASE_URL?.trim() ? "live" : "mock");
}

export const prisma: PrismaClient = getOrCreatePrismaClient();

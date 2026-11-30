import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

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

function initPrismaClient(): PrismaClient {
  if (!process.env.DATABASE_URL) {
    return createMockPrismaClient();
  }

  try {
    return new PrismaClient({
      log:
        process.env.NODE_ENV === "development"
          ? ["query", "warn", "error"]
          : ["error"],
    });
  } catch {
    return createMockPrismaClient();
  }
}

export const prisma: PrismaClient = globalForPrisma.prisma ?? initPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

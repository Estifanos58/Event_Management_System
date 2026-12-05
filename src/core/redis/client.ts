import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import Redis from "ioredis";

type StoredValue = {
  value: string;
  expiresAt: number | null;
};

export interface RedisClientLike extends EventEmitter {
  status: string;
  connect(): Promise<void>;
  quit(): Promise<string>;
  disconnect(): void;
  ping?(): Promise<string>;
  get(key: string): Promise<string | null>;
  set(
    key: string,
    value: string | number,
    ...args: Array<string | number>
  ): Promise<"OK" | null>;
  del(key: string): Promise<number>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
  pexpire(key: string, milliseconds: number): Promise<number>;
  ttl(key: string): Promise<number>;
  pttl(key: string): Promise<number>;
  eval(
    script: string,
    numKeys: number,
    ...args: Array<string | number>
  ): Promise<unknown>;
  hincrbyfloat(key: string, field: string, increment: number): Promise<string>;
  hset(key: string, field: string, value: string | number): Promise<number>;
  hget(key: string, field: string): Promise<string | null>;
  hgetall(key: string): Promise<Record<string, string>>;
  lpush(key: string, ...values: string[]): Promise<number>;
  ltrim(key: string, start: number, stop: number): Promise<"OK">;
  lrange(key: string, start: number, stop: number): Promise<string[]>;
  publish(channel: string, message: string): Promise<number>;
  subscribe(...channels: string[]): Promise<number>;
}

const RATE_LIMIT_LUA_MARKER = "-- RATE_LIMIT_ATOMIC_WINDOW";
const RELEASE_LOCK_LUA_MARKER = "-- RELEASE_LOCK_ATOMIC";
const RENEW_LOCK_LUA_MARKER = "-- RENEW_LOCK_ATOMIC";

export const RATE_LIMIT_ATOMIC_SCRIPT = `${RATE_LIMIT_LUA_MARKER}
local current = redis.call("INCR", KEYS[1])
local pttl = redis.call("PTTL", KEYS[1])
if current == 1 or pttl <= 0 then
  redis.call("PEXPIRE", KEYS[1], tonumber(ARGV[1]))
  pttl = tonumber(ARGV[1])
end
return { current, pttl }
`;

const RELEASE_LOCK_ATOMIC_SCRIPT = `${RELEASE_LOCK_LUA_MARKER}
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
`;

const RENEW_LOCK_ATOMIC_SCRIPT = `${RENEW_LOCK_LUA_MARKER}
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("PEXPIRE", KEYS[1], tonumber(ARGV[2]))
end
return 0
`;

export class InMemoryRedis extends EventEmitter implements RedisClientLike {
  status = "ready";
  private readonly kv = new Map<string, StoredValue>();
  private readonly hashes = new Map<string, Map<string, string>>();
  private readonly lists = new Map<string, string[]>();

  private isExpired(key: string): boolean {
    const entry = this.kv.get(key);
    if (!entry) return false;
    if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
      this.kv.delete(key);
      return true;
    }
    return false;
  }

  async connect(): Promise<void> {
    this.status = "ready";
  }

  async quit(): Promise<"OK"> {
    this.status = "end";
    return "OK";
  }

  disconnect(): void {
    this.status = "end";
  }

  async ping(): Promise<"PONG"> {
    return "PONG";
  }

  async get(key: string): Promise<string | null> {
    if (this.isExpired(key)) return null;
    return this.kv.get(key)?.value ?? null;
  }

  async set(
    key: string,
    value: string | number,
    ...args: Array<string | number>
  ): Promise<"OK" | null> {
    const strVal = String(value);
    let ttlMs: number | null = null;
    let onlyIfNotExists = false;

    for (let i = 0; i < args.length; i += 1) {
      const token = String(args[i]).toUpperCase();
      if (token === "EX" && i + 1 < args.length) {
        ttlMs = Number(args[i + 1]) * 1000;
        i += 1;
      } else if (token === "PX" && i + 1 < args.length) {
        ttlMs = Number(args[i + 1]);
        i += 1;
      } else if (token === "NX") {
        onlyIfNotExists = true;
      }
    }

    if (onlyIfNotExists && !this.isExpired(key) && this.kv.has(key)) {
      return null;
    }

    this.kv.set(key, {
      value: strVal,
      expiresAt:
        ttlMs !== null && Number.isFinite(ttlMs) ? Date.now() + ttlMs : null,
    });
    return "OK";
  }

  async del(key: string): Promise<number> {
    const existed =
      this.kv.delete(key) || this.hashes.delete(key) || this.lists.delete(key);
    return existed ? 1 : 0;
  }

  async incr(key: string): Promise<number> {
    const current = this.isExpired(key) ? 0 : Number(this.kv.get(key)?.value ?? 0);
    const next = (Number.isFinite(current) ? current : 0) + 1;
    const prevExpiry = this.kv.get(key)?.expiresAt ?? null;
    this.kv.set(key, { value: String(next), expiresAt: prevExpiry });
    return next;
  }

  async expire(key: string, seconds: number): Promise<number> {
    return this.pexpire(key, seconds * 1000);
  }

  async pexpire(key: string, milliseconds: number): Promise<number> {
    const entry = this.kv.get(key);
    if (entry && !this.isExpired(key)) {
      entry.expiresAt = Date.now() + milliseconds;
      return 1;
    }
    return 0;
  }

  async ttl(key: string): Promise<number> {
    const pttl = await this.pttl(key);
    if (pttl < 0) return pttl;
    return Math.max(0, Math.ceil(pttl / 1000));
  }

  async pttl(key: string): Promise<number> {
    if (this.isExpired(key)) return -2;
    const entry = this.kv.get(key);
    if (!entry) return -2;
    if (entry.expiresAt === null) return -1;
    return Math.max(0, entry.expiresAt - Date.now());
  }

  async eval(
    script: string,
    numKeys: number,
    ...args: Array<string | number>
  ): Promise<unknown> {
    if (script.includes(RATE_LIMIT_LUA_MARKER) && numKeys >= 1) {
      const key = String(args[0]);
      const windowMs = Number(args[numKeys] ?? 60_000);
      const current = await this.incr(key);
      let pttl = await this.pttl(key);
      if (current === 1 || pttl <= 0) {
        await this.pexpire(key, windowMs);
        pttl = windowMs;
      }
      return [current, pttl];
    }

    if (script.includes(RELEASE_LOCK_LUA_MARKER) && numKeys >= 1) {
      const key = String(args[0]);
      const expectedToken = String(args[numKeys] ?? "");
      const current = await this.get(key);
      if (current === expectedToken) {
        return this.del(key);
      }
      return 0;
    }

    if (script.includes(RENEW_LOCK_LUA_MARKER) && numKeys >= 1) {
      const key = String(args[0]);
      const expectedToken = String(args[numKeys] ?? "");
      const ttlMs = Number(args[numKeys + 1] ?? 30_000);
      const current = await this.get(key);
      if (current === expectedToken) {
        return this.pexpire(key, ttlMs);
      }
      return 0;
    }

    throw new Error("Unsupported Lua script in InMemoryRedis.");
  }

  async hincrbyfloat(key: string, field: string, increment: number): Promise<string> {
    const hash = this.hashes.get(key) ?? new Map<string, string>();
    const next = Number(hash.get(field) ?? 0) + increment;
    hash.set(field, String(next));
    this.hashes.set(key, hash);
    return String(next);
  }

  async hset(key: string, field: string, value: string | number): Promise<number> {
    const hash = this.hashes.get(key) ?? new Map<string, string>();
    const isNew = !hash.has(field);
    hash.set(field, String(value));
    this.hashes.set(key, hash);
    return isNew ? 1 : 0;
  }

  async hget(key: string, field: string): Promise<string | null> {
    return this.hashes.get(key)?.get(field) ?? null;
  }

  async hgetall(key: string): Promise<Record<string, string>> {
    const hash = this.hashes.get(key);
    if (!hash) return {};
    return Object.fromEntries(hash.entries());
  }

  async lpush(key: string, ...values: string[]): Promise<number> {
    const list = this.lists.get(key) ?? [];
    for (const v of values) {
      list.unshift(String(v));
    }
    this.lists.set(key, list);
    return list.length;
  }

  async ltrim(key: string, start: number, stop: number): Promise<"OK"> {
    const list = this.lists.get(key);
    if (list) {
      this.lists.set(key, list.slice(start, stop + 1));
    }
    return "OK";
  }

  async lrange(key: string, start: number, stop: number): Promise<string[]> {
    const list = this.lists.get(key) ?? [];
    const end = stop < 0 ? list.length + stop + 1 : stop + 1;
    return list.slice(start, end);
  }

  async publish(channel: string, message: string): Promise<number> {
    this.emit("message", channel, message);
    return 1;
  }

  async subscribe(...channels: string[]): Promise<number> {
    return channels.length || 1;
  }
}

export function isProductionRuntimeWithoutBuild(): boolean {
  const isNextBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
  const isTestRunner = process.argv.some((arg) => arg.includes("--test"));
  return process.env.NODE_ENV === "production" && !isNextBuildPhase && !isTestRunner;
}

function createIoRedisClient(redisUrl: string): RedisClientLike {
  const client = new Redis(redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    retryStrategy: (attempt) => Math.min(attempt * 200, 3_000),
  });

  client.on("error", (error) => {
    console.warn("[Redis] Connection error:", error.message);
  });

  return client as unknown as RedisClientLike;
}

function createRedisClient(): RedisClientLike {
  const redisUrl = process.env.REDIS_URL?.trim();
  if (redisUrl) {
    return createIoRedisClient(redisUrl);
  }

  if (isProductionRuntimeWithoutBuild()) {
    throw new Error(
      "REDIS_URL is required in production runtime; refusing InMemoryRedis fallback.",
    );
  }

  return new InMemoryRedis();
}

const globalForRedis = globalThis as unknown as { redis?: RedisClientLike };

export const redis: RedisClientLike = globalForRedis.redis ?? createRedisClient();

if (process.env.NODE_ENV !== "production") {
  globalForRedis.redis = redis;
}

export async function ensureRedisReady(client: RedisClientLike = redis): Promise<boolean> {
  if (client.status === "ready") {
    return true;
  }

  if (client.status === "wait" || client.status === "close" || client.status === "end") {
    try {
      await client.connect();
      const postConnectStatus: string = client.status;
      return postConnectStatus === "ready";
    } catch {
      return false;
    }
  }

  return (client.status as string) === "ready";
}

export async function pingRedis(client: RedisClientLike = redis): Promise<{
  ok: boolean;
  mode: "redis" | "memory";
  error?: string;
}> {
  const mode = client instanceof InMemoryRedis ? "memory" : "redis";
  try {
    const ready = await ensureRedisReady(client);
    if (!ready) {
      return { ok: false, mode, error: "Redis client failed to become ready." };
    }
    if (typeof client.ping === "function") {
      const pong = await client.ping();
      return { ok: pong === "PONG", mode };
    }
    return { ok: true, mode };
  } catch (error) {
    return {
      ok: false,
      mode,
      error: error instanceof Error ? error.message : "Redis ping failed",
    };
  }
}

export async function acquireDistributedLock(
  lockKey: string,
  ttlMs: number,
  client: RedisClientLike = redis,
): Promise<string | null> {
  const token = crypto.randomUUID();
  const ready = await ensureRedisReady(client);
  if (!ready) {
    return null;
  }

  try {
    const result = await client.set(lockKey, token, "PX", Math.max(1_000, ttlMs), "NX");
    return result === "OK" ? token : null;
  } catch {
    return null;
  }
}

export async function renewDistributedLock(
  lockKey: string,
  token: string,
  ttlMs: number,
  client: RedisClientLike = redis,
): Promise<boolean> {
  try {
    const renewed = await client.eval(
      RENEW_LOCK_ATOMIC_SCRIPT,
      1,
      lockKey,
      token,
      Math.max(1_000, ttlMs),
    );
    return Number(renewed) > 0;
  } catch {
    return false;
  }
}

export async function releaseDistributedLock(
  lockKey: string,
  token: string,
  client: RedisClientLike = redis,
): Promise<boolean> {
  try {
    const deleted = await client.eval(RELEASE_LOCK_ATOMIC_SCRIPT, 1, lockKey, token);
    return Number(deleted) > 0;
  } catch {
    return false;
  }
}

export function createRedisPubSubPair(): {
  pub: RedisClientLike;
  sub: RedisClientLike;
} {
  const redisUrl = process.env.REDIS_URL?.trim();
  if (redisUrl) {
    return {
      pub: createIoRedisClient(redisUrl),
      sub: createIoRedisClient(redisUrl),
    };
  }

  if (isProductionRuntimeWithoutBuild()) {
    throw new Error(
      "REDIS_URL is required in production runtime for WebSocket pub/sub.",
    );
  }

  const pub = new InMemoryRedis();
  const sub = new InMemoryRedis();

  pub.publish = async (channel: string, message: string) => {
    sub.emit("message", channel, message);
    return 1;
  };

  return {
    pub,
    sub,
  };
}

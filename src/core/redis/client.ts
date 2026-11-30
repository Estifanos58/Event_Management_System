import { EventEmitter } from "node:events";

// MOCKED — in-memory Redis client for AI Studio (data resets on container sleep)
type StoredValue = {
  value: string;
  expiresAt: number | null;
};

class InMemoryRedis extends EventEmitter {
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

  async get(key: string): Promise<string | null> {
    if (this.isExpired(key)) return null;
    return this.kv.get(key)?.value ?? null;
  }

  async set(key: string, value: string | number, ...args: Array<string | number>): Promise<"OK" | null> {
    const strVal = String(value);
    let ttlSeconds: number | null = null;
    let onlyIfNotExists = false;

    for (let i = 0; i < args.length; i += 1) {
      const token = String(args[i]).toUpperCase();
      if (token === "EX" && i + 1 < args.length) {
        ttlSeconds = Number(args[i + 1]);
        i += 1;
      } else if (token === "PX" && i + 1 < args.length) {
        ttlSeconds = Number(args[i + 1]) / 1000;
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
      expiresAt: ttlSeconds !== null && Number.isFinite(ttlSeconds) ? Date.now() + ttlSeconds * 1000 : null,
    });
    return "OK";
  }

  async del(key: string): Promise<number> {
    const existed = this.kv.delete(key) || this.hashes.delete(key) || this.lists.delete(key);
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
    const entry = this.kv.get(key);
    if (entry) {
      entry.expiresAt = Date.now() + seconds * 1000;
      return 1;
    }
    return 0;
  }

  async ttl(key: string): Promise<number> {
    if (this.isExpired(key)) return -2;
    const entry = this.kv.get(key);
    if (!entry) return -2;
    if (entry.expiresAt === null) return -1;
    return Math.max(0, Math.ceil((entry.expiresAt - Date.now()) / 1000));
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

const globalForRedis = globalThis as unknown as { redis?: InMemoryRedis };

export const redis = globalForRedis.redis ?? new InMemoryRedis();

if (process.env.NODE_ENV !== "production") {
  globalForRedis.redis = redis;
}

export function createRedisPubSubPair() {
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

import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { Prisma, ScopeType } from "@prisma/client";
import { ZodError, z } from "zod";
import { resolveSeedExecutionOptions } from "../Seed/seed";
import { verifyChapaPayloadSignature } from "@/core/chapa/signature";
import { loadLocalEnvFiles } from "@/core/env-load";
import { readJsonBody } from "@/core/http/request";
import {
  acquireDistributedLock,
  InMemoryRedis,
  releaseDistributedLock,
} from "@/core/redis/client";
import { evaluateRedisRateLimit } from "@/core/security/rate-limit";
import {
  createWsAuthToken,
  isWsAuthClaimsExpired,
  verifyWsAuthToken,
} from "@/core/ws/auth";
import { canSubscribeToChannel } from "@/core/ws/policy";
import { AuthorizationError, toErrorResponse } from "@/domains/identity/guards";
import { getPermissions } from "@/domains/identity/permissions";
import { resolveInboundProviderAdapter } from "@/domains/integrations/adapters";
import { IntegrationDomainError } from "@/domains/integrations/errors";

test("resolveSeedExecutionOptions requires explicit reset flag and blocks production resets", () => {
  assert.deepEqual(
    resolveSeedExecutionOptions({
      argv: ["node", "seed.ts"],
      env: { NODE_ENV: "development" } as NodeJS.ProcessEnv,
    }),
    { allowReset: false },
  );

  assert.deepEqual(
    resolveSeedExecutionOptions({
      argv: ["node", "seed.ts", "--reset"],
      env: { NODE_ENV: "development" } as NodeJS.ProcessEnv,
    }),
    { allowReset: true },
  );

  assert.deepEqual(
    resolveSeedExecutionOptions({
      argv: ["node", "seed.ts"],
      env: { NODE_ENV: "development", SEED_ALLOW_RESET: "true" } as NodeJS.ProcessEnv,
    }),
    { allowReset: true },
  );

  assert.throws(() => {
    resolveSeedExecutionOptions({
      argv: ["node", "seed.ts", "--reset"],
      env: {
        NODE_ENV: "production",
        SEED_ALLOW_PRODUCTION: "true",
      } as NodeJS.ProcessEnv,
    });
  });

  assert.throws(() => {
    resolveSeedExecutionOptions({
      argv: ["node", "seed.ts"],
      env: { NODE_ENV: "production" } as NodeJS.ProcessEnv,
    });
  });
});

test("verifyChapaPayloadSignature validates HMAC-SHA256 signatures strictly", () => {
  const secret = "chapa_test_webhook_secret_123";
  const rawBody = JSON.stringify({ event: "charge.success", tx_ref: "order-123" });
  const digest = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

  assert.equal(
    verifyChapaPayloadSignature({ rawBody, signature: digest, secretOverride: secret }),
    true,
  );
  assert.equal(
    verifyChapaPayloadSignature({
      rawBody,
      signature: `sha256=${digest}`,
      secretOverride: secret,
    }),
    true,
  );
  assert.equal(
    verifyChapaPayloadSignature({
      rawBody: `${rawBody} `,
      signature: digest,
      secretOverride: secret,
    }),
    false,
  );
  assert.equal(
    verifyChapaPayloadSignature({
      rawBody,
      signature: null,
      secretOverride: secret,
    }),
    false,
  );
  assert.equal(
    verifyChapaPayloadSignature({
      rawBody,
      signature: "not-hex!!",
      secretOverride: secret,
    }),
    false,
  );
});

test("resolveInboundProviderAdapter rejects unsupported providers and verifies shared secret", () => {
  assert.throws(
    () => resolveInboundProviderAdapter("PAYMENT", "UNSUPPORTED_GATEWAY"),
    (error: unknown) =>
      error instanceof IntegrationDomainError &&
      error.status === 422 &&
      error.code === "INTEGRATION_PROVIDER_NOT_SUPPORTED",
  );

  const prevSecret = process.env.MESSAGING_WEBHOOK_SECRET;
  process.env.MESSAGING_WEBHOOK_SECRET = "msg_shared_secret_xyz";
  try {
    const adapter = resolveInboundProviderAdapter("MESSAGING", "GENERIC_MESSAGING");
    assert.equal(
      adapter.verifySignature({
        signature: "msg_shared_secret_xyz",
        rawBody: "{}",
        payload: {},
      }),
      true,
    );
    assert.equal(
      adapter.verifySignature({
        signature: "wrong_secret",
        rawBody: "{}",
        payload: {},
      }),
      false,
    );
    assert.equal(
      adapter.verifySignature({
        signature: null,
        rawBody: "{}",
        payload: {},
      }),
      false,
    );
  } finally {
    if (prevSecret === undefined) {
      delete process.env.MESSAGING_WEBHOOK_SECRET;
    } else {
      process.env.MESSAGING_WEBHOOK_SECRET = prevSecret;
    }
  }
});

test("WebSocket auth tokens enforce signature, expiration, and channel ACLs", () => {
  const { token } = createWsAuthToken({
    userId: "user_1",
    eventId: "event_A",
    permissions: { metrics: true, incident: false },
    ttlSeconds: 60,
  });

  const claims = verifyWsAuthToken(token);
  assert.equal(claims.sub, "user_1");
  assert.equal(claims.eventId, "event_A");
  assert.equal(isWsAuthClaimsExpired(claims), false);

  assert.equal(canSubscribeToChannel("event:event_A:checkin", claims), true);
  assert.equal(canSubscribeToChannel("event:event_A:gate:gate_1", claims), true);
  assert.equal(canSubscribeToChannel("event:event_A:incidents", claims), false);
  assert.equal(canSubscribeToChannel("event:event_B:checkin", claims), false);

  const tampered = `${token.slice(0, -4)}AAAA`;
  assert.throws(() => verifyWsAuthToken(tampered));

  const expired = createWsAuthToken({
    userId: "user_1",
    eventId: "event_A",
    permissions: { metrics: true, incident: true },
    ttlSeconds: -10,
  });
  assert.throws(() => verifyWsAuthToken(expired.token), /expired/i);
});

test("Redis rate limiter and distributed locks enforce limits and exclusive ownership", async () => {
  const redisClient = new InMemoryRedis();
  const policy = {
    namespace: "checkout",
    maxRequests: 2,
    windowSeconds: 5,
  };

  const first = await evaluateRedisRateLimit("rl:test:key", policy, redisClient);
  const second = await evaluateRedisRateLimit("rl:test:key", policy, redisClient);
  const third = await evaluateRedisRateLimit("rl:test:key", policy, redisClient);

  assert.equal(first.allowed, true);
  assert.equal(first.remaining, 1);
  assert.equal(second.allowed, true);
  assert.equal(second.remaining, 0);
  assert.equal(third.allowed, false);
  assert.equal(third.remaining, 0);

  const token1 = await acquireDistributedLock("lock:worker", 5_000, redisClient);
  assert.ok(token1);
  const token2 = await acquireDistributedLock("lock:worker", 5_000, redisClient);
  assert.equal(token2, null);

  assert.equal(await releaseDistributedLock("lock:worker", "wrong-token", redisClient), false);
  assert.equal(await releaseDistributedLock("lock:worker", token1, redisClient), true);

  const token3 = await acquireDistributedLock("lock:worker", 5_000, redisClient);
  assert.ok(token3);
});

test("readJsonBody, toErrorResponse, and PERSONAL scope IDOR guard behave safely", async () => {
  const emptyReq = new Request("http://localhost/api/test", { method: "POST", body: "" });
  assert.deepEqual(await readJsonBody(emptyReq), {});

  const invalidReq = new Request("http://localhost/api/test", {
    method: "POST",
    body: "{not valid json",
  });
  await assert.rejects(() => readJsonBody(invalidReq), SyntaxError);

  const arrayReq = new Request("http://localhost/api/test", {
    method: "POST",
    body: "[1, 2, 3]",
  });
  await assert.rejects(() => readJsonBody(arrayReq), SyntaxError);

  assert.equal(toErrorResponse(new AuthorizationError(403, "Denied")).status, 403);
  assert.equal(toErrorResponse(new SyntaxError("Bad JSON")).status, 400);

  const parsedZod = z.object({ count: z.number() }).safeParse({ count: "bad" });
  assert.equal(parsedZod.success, false);
  if (!parsedZod.success) {
    assert.equal(toErrorResponse(parsedZod.error satisfies ZodError).status, 400);
  }

  assert.equal(
    toErrorResponse(
      new Prisma.PrismaClientKnownRequestError("Unique", {
        code: "P2002",
        clientVersion: "6.19.3",
      }),
    ).status,
    409,
  );
  assert.equal(
    toErrorResponse(
      new Prisma.PrismaClientKnownRequestError("Missing", {
        code: "P2025",
        clientVersion: "6.19.3",
      }),
    ).status,
    404,
  );

  // Cross-user PERSONAL scope must resolve with zero permissions immediately.
  const crossPersonal = await getPermissions("user_attacker", {
    type: ScopeType.PERSONAL,
    id: "user_victim",
  });
  assert.equal(crossPersonal.roles.length, 0);
  assert.equal(crossPersonal.permissions.size, 0);
});

test("loadLocalEnvFiles normalizes Postgres URL aliases when DATABASE_URL is unset", () => {
  const prevDb = process.env.DATABASE_URL;
  const prevPostgresUrl = process.env.POSTGRES_URL;
  try {
    delete process.env.DATABASE_URL;
    process.env.POSTGRES_URL = "postgresql://postgres:secret@localhost:5432/events";

    loadLocalEnvFiles();
    assert.equal(
      process.env.DATABASE_URL,
      "postgresql://postgres:secret@localhost:5432/events",
    );
  } finally {
    if (prevDb === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = prevDb;
    }

    if (prevPostgresUrl === undefined) {
      delete process.env.POSTGRES_URL;
    } else {
      process.env.POSTGRES_URL = prevPostgresUrl;
    }
  }
});

import "../env-load";

import { createServer } from "node:http";
import { env } from "../env";
import { createRedisPubSubPair } from "../redis/client";
import {
  isWsAuthClaimsExpired,
  verifyWsAuthToken,
  type WsAuthClaims,
} from "./auth";
import {
  WS_BROADCAST_REDIS_CHANNEL,
  WS_CHANNELS,
  WS_EVENTS,
  type WsBroadcastMessage,
  type WsEnvelope,
} from "./events";
import {
  getChannelStats,
  publishToChannel,
  removeSocket,
  subscribeSocket,
  unsubscribeSocket,
} from "./hub";
import { canSubscribeToChannel } from "./policy";
import { WebSocketServer, type WebSocket } from "ws";

function isOriginAllowed(origin: string | undefined) {
  if (!origin) {
    return false;
  }

  const allowedOrigins = env.WS_ALLOWED_ORIGIN.split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  try {
    const normalizedOrigin = new URL(origin).origin;
    return allowedOrigins.some((allowed) => {
      try {
        return new URL(allowed).origin === normalizedOrigin;
      } catch {
        return allowed === origin;
      }
    });
  } catch {
    return allowedOrigins.includes(origin);
  }
}

function toSystemErrorEnvelope(message: string): WsEnvelope<{ message: string }> {
  return {
    type: WS_EVENTS.SYSTEM_ERROR,
    payload: { message },
  };
}

function getAuthTokenFromPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const tokenValue = (payload as { token?: unknown }).token;

  if (typeof tokenValue !== "string") {
    return null;
  }

  const token = tokenValue.trim();
  return token.length > 0 ? token : null;
}

function isWsBroadcastMessage(value: unknown): value is WsBroadcastMessage {
  if (!value || typeof value !== "object") {
    return false;
  }

  const payload = value as {
    channel?: unknown;
    event?: { type?: unknown };
  };

  return (
    typeof payload.channel === "string" &&
    !!payload.event &&
    typeof payload.event.type === "string"
  );
}

const socketClaims = new WeakMap<WebSocket, WsAuthClaims>();
const socketExpiryTimers = new WeakMap<WebSocket, NodeJS.Timeout>();
const redisPubSub = createRedisPubSubPair();

function clearSocketExpiryTimer(socket: WebSocket) {
  const existing = socketExpiryTimers.get(socket);
  if (existing) {
    clearTimeout(existing);
    socketExpiryTimers.delete(socket);
  }
}

function expireSocketSession(
  socket: WebSocket,
  reason = "WebSocket auth token expired.",
) {
  clearSocketExpiryTimer(socket);
  socketClaims.delete(socket);
  removeSocket(socket);

  if (socket.readyState === socket.OPEN) {
    socket.send(JSON.stringify(toSystemErrorEnvelope(reason)));
    socket.close(1008, reason);
  }
}

function scheduleSocketExpiration(socket: WebSocket, claims: WsAuthClaims) {
  clearSocketExpiryTimer(socket);
  const ttlMs = claims.exp * 1000 - Date.now();

  if (ttlMs <= 0) {
    expireSocketSession(socket);
    return;
  }

  // Cap single setTimeout delay under Node.js 32-bit max (~24.8 days)
  const delayMs = Math.min(ttlMs, 2_000_000_000);
  const timer = setTimeout(() => {
    if (isWsAuthClaimsExpired(claims)) {
      expireSocketSession(socket);
    } else {
      scheduleSocketExpiration(socket, claims);
    }
  }, delayMs);
  timer.unref?.();
  socketExpiryTimers.set(socket, timer);
}

function getValidSocketClaims(socket: WebSocket): WsAuthClaims | null {
  const claims = socketClaims.get(socket);
  if (!claims) {
    return null;
  }

  if (isWsAuthClaimsExpired(claims)) {
    expireSocketSession(socket);
    return null;
  }

  return claims;
}

function isSocketAuthorizedForChannel(socket: WebSocket, channel: string): boolean {
  const claims = getValidSocketClaims(socket);
  if (!claims) {
    return false;
  }

  return canSubscribeToChannel(channel, claims);
}

async function bootstrapRedisSubscription() {
  try {
    await redisPubSub.sub.connect();
    await redisPubSub.sub.subscribe(WS_BROADCAST_REDIS_CHANNEL);

    redisPubSub.sub.on("message", (_channel, message) => {
      try {
        const parsed = JSON.parse(message) as unknown;

        if (!isWsBroadcastMessage(parsed)) {
          return;
        }

        publishToChannel(parsed.channel, parsed.event, (socket) =>
          isSocketAuthorizedForChannel(socket, parsed.channel),
        );
      } catch {
        console.warn("Failed to parse WebSocket broadcast message from Redis.");
      }
    });
  } catch (error) {
    console.error("WebSocket Redis subscription bootstrap failed.", {
      error: error instanceof Error ? error.message : "unknown",
    });
  }
}

void bootstrapRedisSubscription();

const server = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        status: "ok",
        channels: getChannelStats(),
      }),
    );
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not Found" }));
});

const wss = new WebSocketServer({ server, path: "/ws" });
const HEARTBEAT_INTERVAL_MS = 30_000;
let heartbeatInterval: NodeJS.Timeout | null = null;

function runHeartbeatTick() {
  if (wss.clients.size === 0) {
    stopHeartbeatIfIdle();
    return;
  }

  for (const client of wss.clients) {
    if (socketClaims.has(client)) {
      getValidSocketClaims(client);
    }
  }

  // Only broadcast system heartbeat if at least one client is subscribed to SYSTEM.
  if ((getChannelStats()[WS_CHANNELS.SYSTEM] ?? 0) > 0) {
    publishToChannel(
      WS_CHANNELS.SYSTEM,
      {
        type: WS_EVENTS.SYSTEM_PONG,
        payload: { timestamp: new Date().toISOString() },
      },
      (socket) => isSocketAuthorizedForChannel(socket, WS_CHANNELS.SYSTEM),
    );
  }
}

function startHeartbeatIfNeeded() {
  if (heartbeatInterval || wss.clients.size === 0) {
    return;
  }

  heartbeatInterval = setInterval(runHeartbeatTick, HEARTBEAT_INTERVAL_MS);
  heartbeatInterval.unref?.();
}

function stopHeartbeatIfIdle() {
  if (heartbeatInterval && wss.clients.size === 0) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
}

wss.on("connection", (socket, req) => {
  if (!isOriginAllowed(req.headers.origin)) {
    socket.close(1008, "Origin not allowed");
    return;
  }

  startHeartbeatIfNeeded();

  const connectedEnvelope: WsEnvelope = {
    type: WS_EVENTS.SYSTEM_CONNECTED,
    payload: {
      timestamp: new Date().toISOString(),
      authenticated: false,
    },
  };
  socket.send(JSON.stringify(connectedEnvelope));

  socket.on("message", (raw) => {
    try {
      const message = JSON.parse(raw.toString()) as WsEnvelope;

      if (message.type === "auth") {
        const token = getAuthTokenFromPayload(message.payload);

        if (!token) {
          socket.send(
            JSON.stringify(toSystemErrorEnvelope("WebSocket auth token is required.")),
          );
          return;
        }

        try {
          const claims = verifyWsAuthToken(token);
          socketClaims.set(socket, claims);
          scheduleSocketExpiration(socket, claims);

          socket.send(
            JSON.stringify({
              type: WS_EVENTS.SYSTEM_CONNECTED,
              payload: {
                timestamp: new Date().toISOString(),
                authenticated: true,
                eventId: claims.eventId,
                permissions: claims.permissions,
                expiresAt: new Date(claims.exp * 1000).toISOString(),
              },
            } satisfies WsEnvelope),
          );
        } catch {
          clearSocketExpiryTimer(socket);
          socketClaims.delete(socket);
          removeSocket(socket);
          socket.send(
            JSON.stringify(toSystemErrorEnvelope("WebSocket auth token is invalid or expired.")),
          );
        }

        return;
      }

      if (message.type === "ping") {
        // Evict expired authenticated sockets on ping instead of extending silent stale sessions.
        if (socketClaims.has(socket) && !getValidSocketClaims(socket)) {
          return;
        }

        const pongEnvelope: WsEnvelope = {
          type: WS_EVENTS.SYSTEM_PONG,
          payload: { timestamp: new Date().toISOString() },
        };
        socket.send(JSON.stringify(pongEnvelope));
        return;
      }

      if (message.type === "subscribe" && message.channel) {
        const claims = getValidSocketClaims(socket);

        if (!claims) {
          socket.send(
            JSON.stringify(
              toSystemErrorEnvelope(
                "Authenticate first using a valid WebSocket auth token before subscribing.",
              ),
            ),
          );
          return;
        }

        if (!canSubscribeToChannel(message.channel, claims)) {
          socket.send(
            JSON.stringify(
              toSystemErrorEnvelope(
                "Not authorized to subscribe to the requested channel.",
              ),
            ),
          );
          return;
        }

        subscribeSocket(socket, message.channel);
        return;
      }

      if (message.type === "unsubscribe" && message.channel) {
        unsubscribeSocket(socket, message.channel);
      }
    } catch {
      socket.send(
        JSON.stringify(toSystemErrorEnvelope("Invalid WebSocket payload.")),
      );
    }
  });

  socket.on("close", () => {
    clearSocketExpiryTimer(socket);
    socketClaims.delete(socket);
    removeSocket(socket);
    stopHeartbeatIfIdle();
  });
});

server.listen(env.WS_PORT, () => {
  console.log(`WebSocket server listening on ws://localhost:${env.WS_PORT}/ws`);
});

process.on("SIGTERM", () => {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }

  Promise.allSettled([redisPubSub.sub.quit(), redisPubSub.pub.quit()]).finally(() => {
    wss.close(() => {
      server.close(() => process.exit(0));
    });
  });
});

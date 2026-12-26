import "./env-load";
import crypto from "node:crypto";
import { z } from "zod";

const globalForEnv = globalThis as unknown as {
  __ephemeralDevAuthSecret?: string;
};

function getEphemeralDevAuthSecret() {
  if (!globalForEnv.__ephemeralDevAuthSecret) {
    globalForEnv.__ephemeralDevAuthSecret = crypto.randomBytes(32).toString("hex");
  }

  return globalForEnv.__ephemeralDevAuthSecret;
}

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().min(1).optional(),
    DIRECT_URL: z.string().min(1).optional(),
    CRON_SECRET: z.string().min(16).optional(),
    REDIS_URL: z.string().min(1).optional(),
    BETTER_AUTH_SECRET: z.string().min(1).optional(),
    CHECKIN_QR_SECRET: z.string().min(1).optional(),
    BETTER_AUTH_URL: z.string().url().default("http://localhost:3000"),
    NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
    CHAPA_SECRET_KEY: z.string().min(1).optional(),
    CHAPA_WEBHOOK_SECRET: z.string().min(1).optional(),
    CHAPA_BASE_URL: z.string().url().default("https://api.chapa.co/v1"),
    TELEBIRR_APP_ID: z.string().min(1).optional(),
    TELEBIRR_APP_KEY: z.string().min(1).optional(),
    TELEBIRR_MERCHANT_CODE: z.string().min(1).optional(),
    TELEBIRR_WEBHOOK_SECRET: z.string().min(1).optional(),
    TELEBIRR_BASE_URL: z.string().url().optional(),
    CBE_BIRR_MERCHANT_ID: z.string().min(1).optional(),
    CBE_BIRR_API_KEY: z.string().min(1).optional(),
    CBE_BIRR_WEBHOOK_SECRET: z.string().min(1).optional(),
    CBE_BIRR_BASE_URL: z.string().url().optional(),
    SANTIMPAY_MERCHANT_ID: z.string().min(1).optional(),
    SANTIMPAY_API_KEY: z.string().min(1).optional(),
    SANTIMPAY_WEBHOOK_SECRET: z.string().min(1).optional(),
    SANTIMPAY_BASE_URL: z.string().url().optional(),
    WALLET_PASS_SIGNING_SECRET: z.string().min(1).optional(),
    APPLE_WALLET_TEAM_ID: z.string().min(1).optional(),
    APPLE_WALLET_PASS_TYPE_ID: z.string().min(1).optional(),
    GOOGLE_WALLET_ISSUER_ID: z.string().min(1).optional(),
    GMAIL_SMTP_USER: z
      .string()
      .email("GMAIL_SMTP_USER must be a valid email address")
      .optional(),
    GMAIL_SMTP_APP_PASSWORD: z.string().min(1).optional(),
    EMAIL_FROM_NAME: z.string().trim().min(1).default("Dinkinesh - EEMS"),
    EMAIL_FROM_ADDRESS: z
      .string()
      .email("EMAIL_FROM_ADDRESS must be a valid email address")
      .optional(),
    EMAIL_REPLY_TO: z
      .string()
      .email("EMAIL_REPLY_TO must be a valid email address")
      .optional(),
    SMS_WEBHOOK_URL: z.string().url().optional(),
    SMS_WEBHOOK_AUTH_TOKEN: z.string().min(1).optional(),
    PUSH_WEBHOOK_URL: z.string().url().optional(),
    PUSH_WEBHOOK_AUTH_TOKEN: z.string().min(1).optional(),
    SECURITY_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
    SECURITY_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(25),
    SECURITY_HIGH_RISK_RATE_LIMIT_MAX_REQUESTS: z.coerce
      .number()
      .int()
      .positive()
      .default(12),
    SECURITY_WEBHOOK_REPLAY_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(900),
    SECURITY_WEBHOOK_MAX_CLOCK_SKEW_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(300),
    DATA_EXPORT_TTL_HOURS: z.coerce.number().int().positive().default(24),
    DATA_EXPORT_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
    INBOUND_PAYLOAD_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
    NOTIFICATION_RETENTION_DAYS: z.coerce.number().int().positive().default(120),
    OPS_LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
    OPS_METRICS_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
    OPS_ALERT_SUPPRESSION_SECONDS: z.coerce.number().int().positive().default(900),
    OPS_ALERT_PAYMENT_CAPTURE_NO_TICKET_MINUTES: z.coerce
      .number()
      .int()
      .positive()
      .default(10),
    OPS_ALERT_INVENTORY_DRIFT_THRESHOLD: z.coerce.number().int().min(0).default(0),
    OPS_ALERT_CHECKIN_API_P95_MS_THRESHOLD: z.coerce
      .number()
      .positive()
      .default(250),
    OPS_ALERT_CHECKIN_ERROR_RATE_THRESHOLD: z.coerce
      .number()
      .min(0)
      .max(1)
      .default(0.05),
    OPS_ALERT_WEBHOOK_BACKLOG_THRESHOLD: z.coerce
      .number()
      .int()
      .positive()
      .default(500),
    OPS_ALERT_WEBHOOK_DEAD_LETTER_THRESHOLD: z.coerce
      .number()
      .int()
      .positive()
      .default(25),
    OPS_ALERT_DEPENDENCY_FAILURE_COUNT_THRESHOLD: z.coerce
      .number()
      .int()
      .positive()
      .default(50),
    WS_PORT: z.coerce.number().int().positive().default(3001),
    WS_ALLOWED_ORIGIN: z.string().min(1).default("http://localhost:3000"),
  })
  .superRefine((data, ctx) => {
    const isNextBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
    const isTestRunner = process.argv.some((arg) => arg.includes("--test"));
    if (data.NODE_ENV === "production" && !isNextBuildPhase && !isTestRunner) {
      if (!data.BETTER_AUTH_SECRET || data.BETTER_AUTH_SECRET.length < 32) {
        ctx.addIssue({
          code: "custom",
          path: ["BETTER_AUTH_SECRET"],
          message:
            "BETTER_AUTH_SECRET must be explicitly configured (at least 32 characters) in production.",
        });
      }

      if (!data.REDIS_URL) {
        ctx.addIssue({
          code: "custom",
          path: ["REDIS_URL"],
          message:
            "REDIS_URL is mandatory in production for distributed rate limiting, replay protection, and worker locks.",
        });
      }
    }
  });

const parsed = envSchema.safeParse({
  NODE_ENV: process.env.NODE_ENV,
  DATABASE_URL: process.env.DATABASE_URL || undefined,
  DIRECT_URL: process.env.DIRECT_URL || undefined,
  CRON_SECRET: process.env.CRON_SECRET || undefined,
  REDIS_URL: process.env.REDIS_URL || undefined,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET || undefined,
  CHECKIN_QR_SECRET: process.env.CHECKIN_QR_SECRET || undefined,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL || undefined,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
  CHAPA_SECRET_KEY: process.env.CHAPA_SECRET_KEY || undefined,
  CHAPA_WEBHOOK_SECRET: process.env.CHAPA_WEBHOOK_SECRET || undefined,
  CHAPA_BASE_URL: process.env.CHAPA_BASE_URL || undefined,
  TELEBIRR_APP_ID: process.env.TELEBIRR_APP_ID || undefined,
  TELEBIRR_APP_KEY: process.env.TELEBIRR_APP_KEY || undefined,
  TELEBIRR_MERCHANT_CODE: process.env.TELEBIRR_MERCHANT_CODE || undefined,
  TELEBIRR_WEBHOOK_SECRET: process.env.TELEBIRR_WEBHOOK_SECRET || undefined,
  TELEBIRR_BASE_URL: process.env.TELEBIRR_BASE_URL || undefined,
  CBE_BIRR_MERCHANT_ID: process.env.CBE_BIRR_MERCHANT_ID || undefined,
  CBE_BIRR_API_KEY: process.env.CBE_BIRR_API_KEY || undefined,
  CBE_BIRR_WEBHOOK_SECRET: process.env.CBE_BIRR_WEBHOOK_SECRET || undefined,
  CBE_BIRR_BASE_URL: process.env.CBE_BIRR_BASE_URL || undefined,
  SANTIMPAY_MERCHANT_ID: process.env.SANTIMPAY_MERCHANT_ID || undefined,
  SANTIMPAY_API_KEY: process.env.SANTIMPAY_API_KEY || undefined,
  SANTIMPAY_WEBHOOK_SECRET: process.env.SANTIMPAY_WEBHOOK_SECRET || undefined,
  SANTIMPAY_BASE_URL: process.env.SANTIMPAY_BASE_URL || undefined,
  WALLET_PASS_SIGNING_SECRET: process.env.WALLET_PASS_SIGNING_SECRET || undefined,
  APPLE_WALLET_TEAM_ID: process.env.APPLE_WALLET_TEAM_ID || undefined,
  APPLE_WALLET_PASS_TYPE_ID: process.env.APPLE_WALLET_PASS_TYPE_ID || undefined,
  GOOGLE_WALLET_ISSUER_ID: process.env.GOOGLE_WALLET_ISSUER_ID || undefined,
  GMAIL_SMTP_USER: process.env.GMAIL_SMTP_USER || undefined,
  GMAIL_SMTP_APP_PASSWORD: process.env.GMAIL_SMTP_APP_PASSWORD || undefined,
  EMAIL_FROM_NAME: process.env.EMAIL_FROM_NAME || undefined,
  EMAIL_FROM_ADDRESS: process.env.EMAIL_FROM_ADDRESS || undefined,
  EMAIL_REPLY_TO: process.env.EMAIL_REPLY_TO || undefined,
  SMS_WEBHOOK_URL: process.env.SMS_WEBHOOK_URL || undefined,
  SMS_WEBHOOK_AUTH_TOKEN: process.env.SMS_WEBHOOK_AUTH_TOKEN || undefined,
  PUSH_WEBHOOK_URL: process.env.PUSH_WEBHOOK_URL || undefined,
  PUSH_WEBHOOK_AUTH_TOKEN: process.env.PUSH_WEBHOOK_AUTH_TOKEN || undefined,
  SECURITY_RATE_LIMIT_WINDOW_SECONDS: process.env.SECURITY_RATE_LIMIT_WINDOW_SECONDS,
  SECURITY_RATE_LIMIT_MAX_REQUESTS: process.env.SECURITY_RATE_LIMIT_MAX_REQUESTS,
  SECURITY_HIGH_RISK_RATE_LIMIT_MAX_REQUESTS:
    process.env.SECURITY_HIGH_RISK_RATE_LIMIT_MAX_REQUESTS,
  SECURITY_WEBHOOK_REPLAY_WINDOW_SECONDS:
    process.env.SECURITY_WEBHOOK_REPLAY_WINDOW_SECONDS,
  SECURITY_WEBHOOK_MAX_CLOCK_SKEW_SECONDS:
    process.env.SECURITY_WEBHOOK_MAX_CLOCK_SKEW_SECONDS,
  DATA_EXPORT_TTL_HOURS: process.env.DATA_EXPORT_TTL_HOURS,
  DATA_EXPORT_RETENTION_DAYS: process.env.DATA_EXPORT_RETENTION_DAYS,
  INBOUND_PAYLOAD_RETENTION_DAYS: process.env.INBOUND_PAYLOAD_RETENTION_DAYS,
  NOTIFICATION_RETENTION_DAYS: process.env.NOTIFICATION_RETENTION_DAYS,
  OPS_LOG_LEVEL: process.env.OPS_LOG_LEVEL,
  OPS_METRICS_WINDOW_MINUTES: process.env.OPS_METRICS_WINDOW_MINUTES,
  OPS_ALERT_SUPPRESSION_SECONDS: process.env.OPS_ALERT_SUPPRESSION_SECONDS,
  OPS_ALERT_PAYMENT_CAPTURE_NO_TICKET_MINUTES:
    process.env.OPS_ALERT_PAYMENT_CAPTURE_NO_TICKET_MINUTES,
  OPS_ALERT_INVENTORY_DRIFT_THRESHOLD:
    process.env.OPS_ALERT_INVENTORY_DRIFT_THRESHOLD,
  OPS_ALERT_CHECKIN_API_P95_MS_THRESHOLD:
    process.env.OPS_ALERT_CHECKIN_API_P95_MS_THRESHOLD,
  OPS_ALERT_CHECKIN_ERROR_RATE_THRESHOLD:
    process.env.OPS_ALERT_CHECKIN_ERROR_RATE_THRESHOLD,
  OPS_ALERT_WEBHOOK_BACKLOG_THRESHOLD:
    process.env.OPS_ALERT_WEBHOOK_BACKLOG_THRESHOLD,
  OPS_ALERT_WEBHOOK_DEAD_LETTER_THRESHOLD:
    process.env.OPS_ALERT_WEBHOOK_DEAD_LETTER_THRESHOLD,
  OPS_ALERT_DEPENDENCY_FAILURE_COUNT_THRESHOLD:
    process.env.OPS_ALERT_DEPENDENCY_FAILURE_COUNT_THRESHOLD,
  WS_PORT: process.env.WS_PORT,
  WS_ALLOWED_ORIGIN: process.env.WS_ALLOWED_ORIGIN || undefined,
});

if (!parsed.success) {
  console.error("Invalid environment variables", parsed.error.flatten().fieldErrors);
  throw new Error("Environment variable validation failed");
}

export function validateProductionEnv(rawEnv: Record<string, string | undefined>) {
  return envSchema.safeParse(rawEnv);
}

export const env = {
  ...parsed.data,
  BETTER_AUTH_SECRET:
    parsed.data.BETTER_AUTH_SECRET ?? getEphemeralDevAuthSecret(),
};

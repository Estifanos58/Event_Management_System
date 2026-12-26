import "../src/core/env-load";

import { prisma } from "../src/core/db/prisma";
import { logInfo } from "../src/core/observability/logger";
import { rotateLegacyTicketQrTokens } from "../src/domains/ticketing/inventory";

async function main() {
  const eventArg = process.argv.find((arg) => arg.startsWith("--event="));
  const eventId = eventArg ? eventArg.slice("--event=".length).trim() || undefined : undefined;

  const rotated = await rotateLegacyTicketQrTokens(eventId);
  logInfo("maintenance.rotate_legacy_qr_tokens.complete", {
    eventId: eventId ?? "all",
    rotated,
  });
}

main()
  .catch((error) => {
    console.error("Failed to rotate legacy QR tokens:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });


import "./src/core/env-load";
import { defineConfig } from "prisma/config";

const databaseUrl =
  process.env.DATABASE_URL?.trim() || "postgresql://localhost:5432/event_empire";
const directUrl = process.env.DIRECT_URL?.trim() || databaseUrl;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx Seed/seed.ts",
  },
  engine: "classic",
  datasource: {
    url: databaseUrl,
    directUrl,
  },
});

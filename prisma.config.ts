
import "./src/core/env-load";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx Seed/seed.ts",
  },
  engine: "classic",
  datasource: {
    url: process.env.DATABASE_URL?.trim() || "postgresql://localhost:5432/event_empire",
  },
});

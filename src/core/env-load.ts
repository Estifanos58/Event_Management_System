type NodeProcessWithLoadEnv = NodeJS.Process & {
  loadEnvFile?: (path?: string) => void;
};

const DB_URL_FALLBACK_KEYS = [
  "POSTGRES_PRISMA_URL",
  "POSTGRES_URL",
  "PRISMA_DATABASE_URL",
  "DIRECT_URL",
] as const;

let envFilesLoaded = false;

export function loadLocalEnvFiles(): void {
  if (typeof process === "undefined") {
    return;
  }

  if (!envFilesLoaded) {
    envFilesLoaded = true;
    const nodeProcess = process as NodeProcessWithLoadEnv;

    if (typeof nodeProcess.loadEnvFile === "function") {
      const mode = process.env.NODE_ENV || "development";
      const candidates = [
        `.env.${mode}.local`,
        ...(mode === "test" ? [] : [".env.local"]),
        `.env.${mode}`,
        ".env",
      ];

      for (const filePath of candidates) {
        try {
          nodeProcess.loadEnvFile(filePath);
        } catch {
          // Ignore missing or unreadable env files; process.env still takes precedence.
        }
      }
    }
  }

  if (!process.env.DATABASE_URL?.trim()) {
    for (const key of DB_URL_FALLBACK_KEYS) {
      const value = process.env[key]?.trim();
      if (value) {
        process.env.DATABASE_URL = value;
        break;
      }
    }
  }
}

loadLocalEnvFiles();

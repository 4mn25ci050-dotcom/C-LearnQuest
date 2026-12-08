import dotenv from "dotenv";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { buildApp } from "./app.js";
import { InMemoryAppRepository } from "./db/inMemoryDb.js";
import { PrismaAppRepository } from "./db/prismaDb.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const envCandidates = [
  resolve(process.cwd(), ".env"),
  resolve(__dirname, "../.env"),
  resolve(__dirname, "../../.env"),
];
for (const envPath of envCandidates) {
  if (existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

const prisma = new PrismaClient();

async function checkDatabase(): Promise<"connected" | "unconfigured" | "disconnected"> {
  if (!process.env.DATABASE_URL) {
    return "unconfigured";
  }
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error("DB_PING_TIMEOUT")), 1500)),
    ]);
    return "connected";
  } catch {
    return "disconnected";
  }
}

const initialDb = process.env.USE_IN_MEMORY_DB === "true" ? "disconnected" : await checkDatabase();
const usePrisma = initialDb === "connected" && process.env.USE_IN_MEMORY_DB !== "true";
const repository = usePrisma ? new PrismaAppRepository(prisma) : new InMemoryAppRepository();

if (!usePrisma) {
  console.warn(
    `[C-Learn Quest] PostgreSQL is ${initialDb}. Running with InMemoryAppRepository for local preview. Start PostgreSQL 16 and run Prisma migrations + seed for persistent DB storage.`
  );
} else {
  console.info("[C-Learn Quest] Connected to PostgreSQL via PrismaAppRepository.");
}

const app = buildApp({ checkDatabase, repository });
const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? "0.0.0.0";

const shutdown = async () => {
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  await prisma.$disconnect();
  process.exit(1);
}

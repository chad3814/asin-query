import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getDatabaseUrl } from "@/lib/env";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;

const globalForDatabase = globalThis as typeof globalThis & {
  asinQueryPool?: Pool;
  asinQueryDb?: Database;
};

function createPool(): Pool {
  return new Pool({
    connectionString: getDatabaseUrl(),
    max: 3,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
  });
}

export function getPool(): Pool {
  globalForDatabase.asinQueryPool ??= createPool();
  return globalForDatabase.asinQueryPool;
}

export function getDb(): Database {
  if (!globalForDatabase.asinQueryDb) {
    globalForDatabase.asinQueryDb = drizzle(getPool(), { schema });
  }

  return globalForDatabase.asinQueryDb;
}

export async function closeDatabase(): Promise<void> {
  const pool = globalForDatabase.asinQueryPool;

  if (pool) {
    await pool.end();
    globalForDatabase.asinQueryPool = undefined;
    globalForDatabase.asinQueryDb = undefined;
  }
}

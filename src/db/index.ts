import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.ts";

declare global {
  var _postgresPool: Pool | undefined;
  var _drizzleDb: NodePgDatabase<typeof schema> | undefined;
}

function getConnectionString(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    ""
  ).trim();
}

export function isSqlConfigured(): boolean {
  if (getConnectionString()) return true;
  return Boolean(
    process.env.SQL_HOST &&
      process.env.SQL_USER &&
      process.env.SQL_PASSWORD &&
      process.env.SQL_DB_NAME
  );
}

export function isAccountStoreConfigured(): boolean {
  return isSqlConfigured() || !process.env.VERCEL;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connStr = getConnectionString();
    const wantSsl =
      process.env.SQL_SSL === "true" ||
      (process.env.SQL_SSL !== "false" &&
        Boolean(connStr) &&
        !connStr.includes("localhost") &&
        !connStr.includes("127.0.0.1"));

    global._postgresPool = connStr
      ? new Pool({
          connectionString: connStr,
          ssl: wantSsl ? { rejectUnauthorized: false } : undefined,
          max: process.env.VERCEL ? 4 : 10,
          connectionTimeoutMillis: 15000,
        })
      : new Pool({
          host: process.env.SQL_HOST,
          port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : undefined,
          user: process.env.SQL_USER,
          password: process.env.SQL_PASSWORD,
          database: process.env.SQL_DB_NAME,
          ssl: process.env.SQL_SSL === "true" ? { rejectUnauthorized: false } : undefined,
          max: process.env.VERCEL ? 4 : 10,
          connectionTimeoutMillis: 15000,
        });

    global._postgresPool.on("error", (err) => {
      console.error("Unexpected error on idle SQL pool client:", err);
    });
  }
  return global._postgresPool;
};

export const db: NodePgDatabase<typeof schema> = new Proxy(
  {} as NodePgDatabase<typeof schema>,
  {
    get(_target, prop, receiver) {
      if (!global._drizzleDb) {
        global._drizzleDb = drizzle(createPool(), { schema });
      }
      const value = Reflect.get(global._drizzleDb, prop, receiver);
      return typeof value === "function" ? value.bind(global._drizzleDb) : value;
    },
  }
);

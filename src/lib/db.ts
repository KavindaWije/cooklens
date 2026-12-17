// Database: SQLite everywhere, via Turso's libSQL client.
// - On your computer: a local file, data/cooklens.db (nothing to set up).
// - Online (Vercel): a Turso database. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.
// Same tables and the same SQL in both places.

import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient, type Client, type InValue } from "@libsql/client";

function connect(): Client {
  const turso = process.env.TURSO_DATABASE_URL?.trim();
  if (turso) return createClient({ url: turso, authToken: process.env.TURSO_AUTH_TOKEN?.trim() });
  if (process.env.VERCEL) {
    // Vercel's disk is temporary: a local file there would lose everyone's accounts.
    throw new Error("TURSO_DATABASE_URL is not set. Add it in the Vercel project's Environment Variables.");
  }
  const local = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "cooklens.db");
  if (local === ":memory:") return createClient({ url: ":memory:" });
  mkdirSync(path.dirname(local), { recursive: true });
  return createClient({ url: `file:${local}` });
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at    INTEGER NOT NULL,
    google_sub    TEXT
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
  CREATE TABLE IF NOT EXISTS favorites (
    id          INTEGER PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipe_key  TEXT NOT NULL,
    recipe_json TEXT NOT NULL,
    created_at  INTEGER NOT NULL,
    UNIQUE (user_id, recipe_key)
  );
`;

async function setUp(client: Client): Promise<Client> {
  await client.executeMultiple(SCHEMA);
  // Databases created before Google sign-in existed don't have google_sub yet.
  try {
    await client.execute("SELECT google_sub FROM users LIMIT 1");
  } catch {
    await client.execute("ALTER TABLE users ADD COLUMN google_sub TEXT");
  }
  await client.execute("CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub ON users(google_sub)");
  return client;
}

// One client per server process, set up once (kept across hot reloads in development).
const g = globalThis as unknown as { __cooklensDb?: Promise<Client> };
function client(): Promise<Client> {
  g.__cooklensDb ??= setUp(connect()).catch((err) => {
    g.__cooklensDb = undefined; // try again on the next request
    throw err;
  });
  return g.__cooklensDb;
}

/** First matching row, or undefined. */
export async function getRow<T>(sql: string, ...args: InValue[]): Promise<T | undefined> {
  const res = await (await client()).execute({ sql, args });
  return res.rows[0] as T | undefined;
}

/** All matching rows. */
export async function allRows<T>(sql: string, ...args: InValue[]): Promise<T[]> {
  const res = await (await client()).execute({ sql, args });
  return res.rows as unknown as T[];
}

/** Run an INSERT/UPDATE/DELETE. */
export async function run(sql: string, ...args: InValue[]): Promise<{ changes: number; lastId: number }> {
  const res = await (await client()).execute({ sql, args });
  return { changes: res.rowsAffected, lastId: Number(res.lastInsertRowid ?? 0) };
}

export type UserRow = {
  id: number;
  email: string;
  name: string;
  password_hash: string;
  created_at: number;
  google_sub: string | null;
};
export type PublicUser = { id: number; email: string; name: string };

export const toPublicUser = (u: Pick<UserRow, "id" | "email" | "name">): PublicUser => ({
  id: Number(u.id),
  email: String(u.email),
  name: String(u.name),
});

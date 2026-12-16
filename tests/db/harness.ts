import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite, type Transaction } from "@electric-sql/pglite";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const MIGRATIONS_DIR = join(ROOT, "supabase", "migrations");

/** Migrations that need Supabase services PGlite does not have. */
const SKIPPED = [/_storage\.sql$/];

export function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

/** Fresh in-memory Postgres with the Supabase shim + every applicable migration. */
export async function createTestDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(readFileSync(join(HERE, "supabase-shim.sql"), "utf8"));
  for (const file of migrationFiles()) {
    if (SKIPPED.some((re) => re.test(file))) continue;
    await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  }
  return db;
}

/** Simulates Supabase Auth creating a user (runs the profile trigger). */
export async function createUser(
  db: PGlite,
  email: string,
  displayName?: string,
): Promise<string> {
  const meta = displayName ? { display_name: displayName } : {};
  const res = await db.query<{ id: string }>(
    "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
    [email, meta],
  );
  return res.rows[0].id;
}

/**
 * Runs `fn` inside a transaction as the given user, exactly as PostgREST
 * would: role `authenticated` (or `anon` when uid is null) with the JWT sub
 * claim set. Throwing inside rolls the transaction back.
 */
export async function asUser<T>(
  db: PGlite,
  uid: string | null,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid ?? ""]);
    await tx.exec(`set local role ${uid ? "authenticated" : "anon"}`);
    return fn(tx);
  });
}

export const asAnon = <T>(db: PGlite, fn: (tx: Transaction) => Promise<T>) =>
  asUser(db, null, fn);

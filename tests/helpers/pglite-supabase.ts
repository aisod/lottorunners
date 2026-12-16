import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createTestDatabase } from "./pglite";

export type TestDatabase = ReturnType<typeof createTestDatabase>;
export type TestUser = { id: string; email: string };

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

// Storage needs Supabase's storage schema, which the database tests do not use.
const SKIPPED_MIGRATIONS = new Set([
  "20260519160000_storage_uploads_bucket.sql",
  "20261212010000_mobile_private_images.sql",
  "20261212020000_mobile_private_image_rules.sql",
]);

// The parts of Supabase that the migrations expect to exist already.
const SUPABASE_STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema auth;
  create table auth.users (
    id uuid primary key,
    email text,
    raw_user_meta_data jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  );
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
  $$;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(auth.jwt() ->> 'sub', '')::uuid
  $$;

  grant usage on schema public, auth to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

  create publication supabase_realtime;

  create schema storage;
  create table storage.buckets (
    id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (bucket_id text, name text, primary key (bucket_id, name));
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated;
  grant select, insert on storage.objects to authenticated;

  create table public.runner_locations (
    runner_id text primary key,
    lat double precision not null,
    lng double precision not null,
    heading double precision,
    updated_at timestamptz not null default now()
  );
`;

/** Creates a PGlite database with the Supabase stubs and every migration applied in order. */
export async function createMigratedDatabase(
  beforeMigration?: (db: TestDatabase, file: string) => Promise<void>,
): Promise<TestDatabase> {
  const db = createTestDatabase();
  await db.exec(SUPABASE_STUBS);
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql") && !SKIPPED_MIGRATIONS.has(name))
    .sort();
  for (const file of files) {
    try {
      await beforeMigration?.(db, file);
      await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`);
    }
  }
  return db;
}

export async function createAuthUser(
  db: TestDatabase,
  user: TestUser,
  meta: Record<string, string>,
): Promise<void> {
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
    user.id,
    user.email,
    JSON.stringify(meta),
  ]);
}

/**
 * Runs `fn` as a signed-in Supabase user, then rolls back so tests stay independent.
 * `setup` runs first in the same transaction as the database owner, for per-test seed rows.
 */
export async function asUser<T>(
  db: TestDatabase,
  user: TestUser,
  fn: () => Promise<T>,
  setup?: () => Promise<void>,
): Promise<T> {
  await db.exec("begin");
  try {
    if (setup) await setup();
    await db.exec("set local role authenticated");
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: user.id, email: user.email, role: "authenticated" }),
    ]);
    return await fn();
  } finally {
    await db.exec("rollback");
  }
}

/** Runs `fn` as the server (service role, bypasses RLS), then rolls back. */
export async function asServiceRole<T>(db: TestDatabase, fn: () => Promise<T>): Promise<T> {
  await db.exec("begin");
  try {
    await db.exec("set local role service_role");
    return await fn();
  } finally {
    await db.exec("rollback");
  }
}

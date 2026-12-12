import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase } from "../helpers/pglite";

type TestDatabase = ReturnType<typeof createTestDatabase>;
type TestUser = { id: string; email: string };

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

// Storage needs Supabase's storage schema, which has nothing to do with profiles.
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

  create table public.runner_locations (
    runner_id text primary key,
    lat double precision not null,
    lng double precision not null,
    heading double precision,
    updated_at timestamptz not null default now()
  );
`;

const CUSTOMER: TestUser = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "customer@test.local",
};
const RUNNER: TestUser = { id: "00000000-0000-4000-8000-000000000002", email: "runner@test.local" };
const ADMIN: TestUser = { id: "00000000-0000-4000-8000-000000000003", email: "admin@test.local" };
const NO_PROFILE: TestUser = {
  id: "00000000-0000-4000-8000-000000000004",
  email: "new@test.local",
};

function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql") && !SKIPPED_MIGRATIONS.has(name))
    .sort();
}

async function createAuthUser(db: TestDatabase, user: TestUser, meta: Record<string, string>) {
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
    user.id,
    user.email,
    JSON.stringify(meta),
  ]);
}

/** Runs `fn` as a signed-in Supabase user, then rolls back so tests stay independent. */
async function asUser<T>(db: TestDatabase, user: TestUser, fn: () => Promise<T>): Promise<T> {
  await db.exec("begin");
  try {
    await db.exec("set local role authenticated");
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: user.id, email: user.email, role: "authenticated" }),
    ]);
    return await fn();
  } finally {
    await db.exec("rollback");
  }
}

async function profileOf(db: TestDatabase, user: TestUser) {
  const result = await db.query<{
    email: string;
    roles: string[];
    primary_role: string | null;
    runner_status: string | null;
    runner_stage: string | null;
  }>(
    "select email, roles, primary_role, runner_status, runner_stage from public.profiles where id = $1",
    [user.id],
  );
  return result.rows[0];
}

describe("profiles RLS and role escalation (migrations on PGlite)", () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = createTestDatabase();
    await db.exec(SUPABASE_STUBS);
    for (const file of migrationFiles()) {
      try {
        await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
      } catch (error) {
        throw new Error(`Migration ${file} failed: ${(error as Error).message}`);
      }
    }

    await createAuthUser(db, CUSTOMER, { roles: "customer", primary_role: "customer" });
    await createAuthUser(db, RUNNER, {
      roles: "customer,runner",
      primary_role: "runner",
      runner_status: "in_progress",
      runner_stage: "documents",
    });
    await createAuthUser(db, ADMIN, { roles: "customer" });
    await db.query(
      "update public.profiles set roles = array['admin','customer'], primary_role = 'admin' where id = $1",
      [ADMIN.id],
    );
    await createAuthUser(db, NO_PROFILE, { roles: "customer" });
    await db.query("delete from public.profiles where id = $1", [NO_PROFILE.id]);
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  it("signup metadata cannot grant admin or approval", async () => {
    const sneaky: TestUser = {
      id: "00000000-0000-4000-8000-000000000009",
      email: "sneaky@test.local",
    };
    await createAuthUser(db, sneaky, {
      roles: "customer,runner,admin",
      primary_role: "admin",
      runner_status: "approved",
    });

    const profile = await profileOf(db, sneaky);
    expect(profile.roles).not.toContain("admin");
    expect(profile.primary_role).not.toBe("admin");
    expect(profile.runner_status).not.toBe("approved");
  });

  it("a user can update their own display name without a policy recursion error", async () => {
    const updated = await asUser(db, CUSTOMER, () =>
      db.query("update public.profiles set display_name = 'New Name' where id = $1 returning id", [
        CUSTOMER.id,
      ]),
    );
    expect(updated.rows).toHaveLength(1);
  });

  it.each([
    ["roles", "array['customer','admin']::text[]"],
    ["primary_role", "'admin'"],
    ["runner_status", "'approved'"],
    ["runner_stage", "'dashboard'"],
    ["email", "'someone-else@test.local'"],
  ])("a user cannot change their own %s", async (column, value) => {
    await expect(
      asUser(db, RUNNER, () =>
        db.query(`update public.profiles set ${column} = ${value} where id = $1`, [RUNNER.id]),
      ),
    ).rejects.toThrow(/permission denied|row-level security/);

    const profile = await profileOf(db, RUNNER);
    expect(profile.roles).not.toContain("admin");
    expect(profile.runner_status).toBe("in_progress");
  });

  it("a user cannot change someone else's profile", async () => {
    const updated = await asUser(db, CUSTOMER, () =>
      db.query("update public.profiles set display_name = 'Hacked' where id = $1 returning id", [
        RUNNER.id,
      ]),
    );
    expect(updated.rows).toHaveLength(0);
  });

  it("a user without a profile cannot insert one with the admin role", async () => {
    await expect(
      asUser(db, NO_PROFILE, () =>
        db.query(
          "insert into public.profiles (id, email, roles, primary_role) values ($1, $2, array['admin','customer'], 'admin')",
          [NO_PROFILE.id, NO_PROFILE.email],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("a user without a profile cannot insert one as an approved runner", async () => {
    await expect(
      asUser(db, NO_PROFILE, () =>
        db.query(
          "insert into public.profiles (id, email, roles, primary_role, runner_status) values ($1, $2, array['customer','runner'], 'runner', 'approved')",
          [NO_PROFILE.id, NO_PROFILE.email],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("ensure_profile_for_user drops admin and approval requests", async () => {
    const profile = await asUser(db, NO_PROFILE, async () => {
      await db.query(
        "select public.ensure_profile_for_user($1, null, array['admin','runner','customer'], 'admin', 'approved', 'dashboard', null)",
        [NO_PROFILE.email],
      );
      return profileOf(db, NO_PROFILE);
    });

    expect(profile.roles).not.toContain("admin");
    expect(profile.primary_role).not.toBe("admin");
    expect(profile.runner_status).not.toBe("approved");
  });

  it("ensure_profile_for_user cannot add roles to an existing profile", async () => {
    const profile = await asUser(db, CUSTOMER, async () => {
      await db.query(
        "select public.ensure_profile_for_user($1, null, array['customer','runner','business'], 'business')",
        [CUSTOMER.email],
      );
      return profileOf(db, CUSTOMER);
    });

    expect(profile.roles).toEqual(["customer"]);
    expect(profile.primary_role).toBe("customer");
  });

  it("update_my_runner_status refuses approval", async () => {
    await expect(
      asUser(db, RUNNER, () => db.query("select public.update_my_runner_status('approved')")),
    ).rejects.toThrow(/Invalid self-service runner status/);
  });

  it("update_my_runner_status lets a runner submit for verification", async () => {
    const profile = await asUser(db, RUNNER, async () => {
      await db.query("select public.update_my_runner_status('pending_verification')");
      return profileOf(db, RUNNER);
    });

    expect(profile.runner_status).toBe("pending_verification");
    expect(profile.runner_stage).toBe("verification");
  });

  it("update_my_runner_status refuses a customer who is not a runner", async () => {
    await expect(
      asUser(db, CUSTOMER, () =>
        db.query("select public.update_my_runner_status('pending_verification')"),
      ),
    ).rejects.toThrow(/cannot make that status change/);
  });

  it("ensure_bootstrap_admin does not promote a user who is not on the allowlist", async () => {
    const result = await asUser(db, CUSTOMER, async () => {
      const promoted = await db.query<{ promoted: boolean }>(
        "select public.ensure_bootstrap_admin() as promoted",
      );
      return { promoted: promoted.rows[0].promoted, profile: await profileOf(db, CUSTOMER) };
    });

    expect(result.promoted).toBe(false);
    expect(result.profile.roles).not.toContain("admin");
  });

  it("an admin can still approve a runner through admin_set_runner_status", async () => {
    const profile = await asUser(db, ADMIN, async () => {
      await db.query("select public.admin_set_runner_status($1, 'approved')", [RUNNER.id]);
      return profileOf(db, RUNNER);
    });

    expect(profile.runner_status).toBe("approved");
  });

  it("a non-admin cannot call admin_set_runner_status", async () => {
    await expect(
      asUser(db, RUNNER, () =>
        db.query("select public.admin_set_runner_status($1, 'approved')", [RUNNER.id]),
      ),
    ).rejects.toThrow(/admin/i);
  });
});

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase } from "../helpers/pglite";

type TestDatabase = ReturnType<typeof createTestDatabase>;
type TestUser = { id: string; email: string };
type Attempt = { rows: number; error: string | null };

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

// Storage needs Supabase's storage schema, which has nothing to do with jobs.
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

const user = (n: number, email: string): TestUser => ({
  id: `00000000-0000-4000-8000-00000000010${n}`,
  email,
});

const CUSTOMER = user(1, "customer@test.local");
const STRANGER = user(2, "stranger@test.local"); // plain customer, owns nothing here
const BUSINESS = user(3, "shop@test.local");
const RUNNER = user(4, "runner@test.local"); // approved
const RUNNER_2 = user(5, "runner2@test.local"); // approved, not assigned to the seeded jobs
const NEW_RUNNER = user(6, "newrunner@test.local"); // not approved
const ADMIN = user(7, "admin@test.local");

const JOB = {
  pending: "job-pending",
  pendingBusiness: "job-pending-business",
  accepted: "job-accepted",
  inProgress: "job-in-progress",
  completed: "job-completed",
};

function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql") && !SKIPPED_MIGRATIONS.has(name))
    .sort();
}

async function createAuthUser(db: TestDatabase, who: TestUser, meta: Record<string, string>) {
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
    who.id,
    who.email,
    JSON.stringify(meta),
  ]);
}

async function insertJob(db: TestDatabase, id: string, payload: Record<string, unknown>) {
  await db.query("insert into public.marketplace_jobs (id, payload) values ($1, $2)", [
    id,
    JSON.stringify({ id, serviceType: "errand", description: "Original", ...payload }),
  ]);
}

/** Runs `fn` as a signed-in Supabase user, then rolls back so tests stay independent. */
async function asUser<T>(db: TestDatabase, who: TestUser, fn: () => Promise<T>): Promise<T> {
  await db.exec("begin");
  try {
    await db.exec("set local role authenticated");
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: who.id, email: who.email, role: "authenticated" }),
    ]);
    return await fn();
  } finally {
    await db.exec("rollback");
  }
}

/** One statement as `who`; reports rows touched or the database error instead of throwing. */
async function attempt(
  db: TestDatabase,
  who: TestUser,
  sql: string,
  params: unknown[] = [],
): Promise<Attempt> {
  return asUser(db, who, async () => {
    try {
      const result = await db.query(sql, params);
      return { rows: result.rows.length, error: null };
    } catch (error) {
      return { rows: 0, error: (error as Error).message };
    }
  });
}

const blocked = (result: Attempt) => result.rows === 0 || result.error !== null;

/** Merge a JSON patch into the job payload. */
function patchSql(patch: Record<string, unknown>): [string, unknown[]] {
  return [
    "update public.marketplace_jobs set payload = payload || $2::jsonb, updated_at = now() where id = $1 returning id",
    [undefined, JSON.stringify(patch)],
  ];
}

function updateJob(db: TestDatabase, who: TestUser, id: string, patch: Record<string, unknown>) {
  const [sql, params] = patchSql(patch);
  params[0] = id;
  return attempt(db, who, sql, params);
}

describe("marketplace_jobs update rules (migrations on PGlite)", () => {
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
    await createAuthUser(db, STRANGER, { roles: "customer", primary_role: "customer" });
    await createAuthUser(db, BUSINESS, { roles: "business", primary_role: "business" });
    await createAuthUser(db, RUNNER, { roles: "customer,runner", primary_role: "runner" });
    await createAuthUser(db, RUNNER_2, { roles: "customer,runner", primary_role: "runner" });
    await createAuthUser(db, NEW_RUNNER, {
      roles: "customer,runner",
      primary_role: "runner",
      runner_status: "in_progress",
    });
    await createAuthUser(db, ADMIN, { roles: "customer" });

    // Approval and the admin role are granted by an admin, never through signup metadata.
    await db.query(
      "update public.profiles set runner_status = 'approved' where id = any($1::uuid[])",
      [[RUNNER.id, RUNNER_2.id]],
    );
    await db.query(
      "update public.profiles set roles = array['admin','customer'], primary_role = 'admin' where id = $1",
      [ADMIN.id],
    );

    await insertJob(db, JOB.pending, {
      status: "pending",
      customerId: CUSTOMER.email,
      customerEmail: CUSTOMER.email,
    });
    await insertJob(db, JOB.pendingBusiness, {
      status: "pending",
      source: "business",
      customerId: BUSINESS.email,
      customerEmail: BUSINESS.email,
      businessId: BUSINESS.email,
      businessEmail: BUSINESS.email,
    });
    for (const [id, status] of [
      [JOB.accepted, "accepted"],
      [JOB.inProgress, "in_progress"],
      [JOB.completed, "completed"],
    ] as const) {
      await insertJob(db, id, {
        status,
        customerId: CUSTOMER.email,
        customerEmail: CUSTOMER.email,
        runnerId: RUNNER.email,
        runnerEmail: RUNNER.email,
        runnerName: "Runner",
      });
    }
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  describe("pending, unassigned job", () => {
    it("the owner can edit it", async () => {
      const result = await updateJob(db, CUSTOMER, JOB.pending, { description: "Edited" });
      expect(result).toEqual({ rows: 1, error: null });
    });

    it("the owner can cancel it", async () => {
      const result = await updateJob(db, CUSTOMER, JOB.pending, { status: "cancelled" });
      expect(result).toEqual({ rows: 1, error: null });
    });

    it("a business owner can edit and cancel its own pending job", async () => {
      expect(await updateJob(db, BUSINESS, JOB.pendingBusiness, { description: "Edited" })).toEqual(
        { rows: 1, error: null },
      );
      expect(await updateJob(db, BUSINESS, JOB.pendingBusiness, { status: "cancelled" })).toEqual({
        rows: 1,
        error: null,
      });
    });

    it("an admin can edit it", async () => {
      const result = await updateJob(db, ADMIN, JOB.pending, { description: "Admin edit" });
      expect(result).toEqual({ rows: 1, error: null });
    });

    it("a stranger cannot edit it", async () => {
      expect(blocked(await updateJob(db, STRANGER, JOB.pending, { description: "Hacked" }))).toBe(
        true,
      );
    });

    it("a stranger cannot cancel it", async () => {
      expect(blocked(await updateJob(db, STRANGER, JOB.pending, { status: "cancelled" }))).toBe(
        true,
      );
    });

    it("an approved runner cannot edit it directly", async () => {
      expect(blocked(await updateJob(db, RUNNER, JOB.pending, { description: "Hacked" }))).toBe(
        true,
      );
    });

    it("an approved runner cannot cancel it directly", async () => {
      expect(blocked(await updateJob(db, RUNNER, JOB.pending, { status: "cancelled" }))).toBe(true);
    });

    it("an approved runner cannot claim it by writing the job payload directly", async () => {
      const result = await updateJob(db, RUNNER, JOB.pending, {
        status: "accepted",
        runnerId: RUNNER.email,
        runnerEmail: RUNNER.email,
      });
      expect(blocked(result)).toBe(true);
    });

    it("an approved runner cannot take it over with an upsert on the same id", async () => {
      const result = await attempt(
        db,
        RUNNER,
        `insert into public.marketplace_jobs (id, payload)
         values ($1, $2::jsonb)
         on conflict (id) do update set payload = excluded.payload
         returning id`,
        [
          JOB.pending,
          JSON.stringify({
            id: JOB.pending,
            status: "pending",
            customerId: RUNNER.email,
            customerEmail: RUNNER.email,
          }),
        ],
      );
      expect(blocked(result)).toBe(true);
    });

    it("a stranger cannot take it over with an upsert on the same id", async () => {
      const result = await attempt(
        db,
        STRANGER,
        `insert into public.marketplace_jobs (id, payload)
         values ($1, $2::jsonb)
         on conflict (id) do update set payload = excluded.payload
         returning id`,
        [
          JOB.pending,
          JSON.stringify({
            id: JOB.pending,
            status: "pending",
            customerId: STRANGER.email,
            customerEmail: STRANGER.email,
          }),
        ],
      );
      expect(blocked(result)).toBe(true);
    });

    it("the owner can still upsert their own pending job (client sync path)", async () => {
      const result = await attempt(
        db,
        CUSTOMER,
        `insert into public.marketplace_jobs (id, payload)
         values ($1, $2::jsonb)
         on conflict (id) do update set payload = excluded.payload
         returning id`,
        [
          JOB.pending,
          JSON.stringify({
            id: JOB.pending,
            status: "pending",
            customerId: CUSTOMER.email,
            customerEmail: CUSTOMER.email,
            description: "Edited via upsert",
          }),
        ],
      );
      expect(result).toEqual({ rows: 1, error: null });
    });
  });

  describe("accepting a job", () => {
    it("an approved runner can accept it through accept_marketplace_job", async () => {
      const accepted = await asUser(db, RUNNER, async () => {
        const result = await db.query<{ job: Record<string, unknown> }>(
          "select public.accept_marketplace_job($1, 'Runner One', '+264811111111') as job",
          [JOB.pending],
        );
        const stored = await db.query<{ payload: Record<string, unknown> }>(
          "select payload from public.marketplace_jobs where id = $1",
          [JOB.pending],
        );
        return { returned: result.rows[0].job, stored: stored.rows[0].payload };
      });

      expect(accepted.returned).toMatchObject({
        status: "accepted",
        runnerId: RUNNER.email,
        runnerEmail: RUNNER.email,
        runnerName: "Runner One",
      });
      expect(accepted.stored).toMatchObject({ status: "accepted", runnerId: RUNNER.email });
    });

    it("a runner who is not approved cannot accept it", async () => {
      const result = await attempt(
        db,
        NEW_RUNNER,
        "select public.accept_marketplace_job($1, 'New', null)",
        [JOB.pending],
      );
      expect(result.error).toMatch(/approved/);
    });

    it("a second runner cannot accept a job that is already accepted", async () => {
      const result = await attempt(
        db,
        RUNNER_2,
        "select public.accept_marketplace_job($1, 'Two', null)",
        [JOB.accepted],
      );
      expect(result.error).toMatch(/no longer available/);
    });
  });

  describe("assigned job", () => {
    it("the assigned runner can progress the status through to completed", async () => {
      const finalStatus = await asUser(db, RUNNER, async () => {
        for (const status of ["en_route", "arrived", "in_progress", "completed"]) {
          const result = await db.query(
            `update public.marketplace_jobs
             set payload = payload || jsonb_build_object('status', $2::text), updated_at = now()
             where id = $1 returning id`,
            [JOB.accepted, status],
          );
          expect(result.rows).toHaveLength(1);
        }
        const stored = await db.query<{ status: string }>(
          "select payload ->> 'status' as status from public.marketplace_jobs where id = $1",
          [JOB.accepted],
        );
        return stored.rows[0].status;
      });
      expect(finalStatus).toBe("completed");
    });

    it("the assigned runner can complete a job with the full payload the client sends", async () => {
      const result = await attempt(
        db,
        RUNNER,
        `update public.marketplace_jobs
         set payload = $2::jsonb, updated_at = now()
         where id = $1 returning id`,
        [
          JOB.inProgress,
          JSON.stringify({
            id: JOB.inProgress,
            serviceType: "errand",
            description: "Original",
            status: "completed",
            completedAt: 1,
            customerId: CUSTOMER.email,
            customerEmail: CUSTOMER.email,
            runnerId: RUNNER.email,
            runnerEmail: RUNNER.email,
            runnerName: "Runner",
          }),
        ],
      );
      expect(result).toEqual({ rows: 1, error: null });
    });

    it("another runner cannot update it", async () => {
      expect(blocked(await updateJob(db, RUNNER_2, JOB.accepted, { status: "en_route" }))).toBe(
        true,
      );
    });

    it("the assigned runner cannot hand the job to someone else or release it", async () => {
      expect(
        blocked(
          await updateJob(db, RUNNER, JOB.accepted, {
            runnerId: RUNNER_2.email,
            runnerEmail: RUNNER_2.email,
          }),
        ),
      ).toBe(true);
      expect(
        blocked(
          await updateJob(db, RUNNER, JOB.accepted, {
            status: "pending",
            runnerId: "",
            runnerEmail: "",
          }),
        ),
      ).toBe(true);
    });

    it("the owner can cancel it before it starts", async () => {
      const result = await updateJob(db, CUSTOMER, JOB.accepted, { status: "cancelled" });
      expect(result).toEqual({ rows: 1, error: null });
    });

    it("the owner can still add a rating to a completed job", async () => {
      const result = await updateJob(db, CUSTOMER, JOB.completed, { rating: 5 });
      expect(result).toEqual({ rows: 1, error: null });
    });

    it("the owner cannot mark it completed", async () => {
      expect(blocked(await updateJob(db, CUSTOMER, JOB.inProgress, { status: "completed" }))).toBe(
        true,
      );
      expect(blocked(await updateJob(db, CUSTOMER, JOB.accepted, { status: "completed" }))).toBe(
        true,
      );
    });

    it("a business owner cannot mark its job completed", async () => {
      const result = await updateJob(db, BUSINESS, JOB.pendingBusiness, { status: "completed" });
      expect(blocked(result)).toBe(true);
    });

    it("the owner cannot mark an unassigned pending job completed", async () => {
      expect(blocked(await updateJob(db, CUSTOMER, JOB.pending, { status: "completed" }))).toBe(
        true,
      );
    });

    it("the owner cannot assign a runner to an unassigned job", async () => {
      expect(
        blocked(
          await updateJob(db, CUSTOMER, JOB.pending, {
            runnerId: RUNNER.email,
            runnerEmail: RUNNER.email,
            status: "accepted",
          }),
        ),
      ).toBe(true);
      expect(
        blocked(await updateJob(db, CUSTOMER, JOB.pending, { runnerId: CUSTOMER.email })),
      ).toBe(true);
      expect(
        blocked(await updateJob(db, CUSTOMER, JOB.pending, { runnerEmail: RUNNER.email })),
      ).toBe(true);
    });

    it("the owner cannot swap the runner on an assigned job", async () => {
      const result = await updateJob(db, CUSTOMER, JOB.accepted, {
        runnerId: RUNNER_2.email,
        runnerEmail: RUNNER_2.email,
      });
      expect(blocked(result)).toBe(true);
    });

    it("the owner cannot insert a job that already has a runner or is completed", async () => {
      const insert = (payload: Record<string, unknown>) =>
        attempt(
          db,
          CUSTOMER,
          "insert into public.marketplace_jobs (id, payload) values ('job-new', $1::jsonb) returning id",
          [
            JSON.stringify({
              id: "job-new",
              customerId: CUSTOMER.email,
              customerEmail: CUSTOMER.email,
              ...payload,
            }),
          ],
        );

      expect(await insert({ status: "pending" })).toEqual({ rows: 1, error: null });
      expect(
        blocked(
          await insert({ status: "accepted", runnerId: RUNNER.email, runnerEmail: RUNNER.email }),
        ),
      ).toBe(true);
      expect(blocked(await insert({ status: "completed" }))).toBe(true);
    });
  });

  describe("admin", () => {
    it("can assign a runner and complete a job with a direct update", async () => {
      const assign = await updateJob(db, ADMIN, JOB.pending, {
        status: "accepted",
        runnerId: RUNNER.email,
        runnerEmail: RUNNER.email,
      });
      expect(assign).toEqual({ rows: 1, error: null });

      const complete = await updateJob(db, ADMIN, JOB.inProgress, { status: "completed" });
      expect(complete).toEqual({ rows: 1, error: null });
    });

    it("can assign a pending job through admin_assign_marketplace_job", async () => {
      const stored = await asUser(db, ADMIN, async () => {
        await db.query("select public.admin_assign_marketplace_job($1, $2, 'Runner One')", [
          JOB.pending,
          RUNNER.email,
        ]);
        const result = await db.query<{ payload: Record<string, unknown> }>(
          "select payload from public.marketplace_jobs where id = $1",
          [JOB.pending],
        );
        return result.rows[0].payload;
      });
      expect(stored).toMatchObject({ status: "accepted", runnerId: RUNNER.email });
    });
  });
});

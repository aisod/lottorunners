import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const admin = { id: "00000000-0000-4000-8000-0000000000d1", email: "scheduler-admin@example.test" };
const user = { id: "00000000-0000-4000-8000-0000000000d2", email: "scheduler-user@example.test" };
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, admin, { roles: "customer" });
  await createAuthUser(db, user, { roles: "customer" });
  await db.query("update profiles set roles=array['admin'] where id=$1", [admin.id]);
});
afterAll(async () => db?.close());

it("warns an admin when pg_cron is unavailable", async () => {
  await asUser(db, admin, async () => {
    expect((await db.query("select status from admin_product_scheduler_health()")).rows[0]).toEqual(
      { status: "missing" },
    );
  });
});

it("does not disclose scheduler status to an ordinary customer", async () => {
  await asUser(db, user, async () => {
    await expect(db.query("select * from admin_product_scheduler_health()")).rejects.toThrow(
      /access denied/i,
    );
  });
});

it("records a successful maintenance run", async () => {
  expect((await db.query<{ ok: boolean }>("select run_product_maintenance() ok")).rows[0].ok).toBe(
    true,
  );
  expect(
    (
      await db.query(
        "select last_success_at is not null as succeeded from product_scheduler_heartbeat",
      )
    ).rows[0],
  ).toEqual({ succeeded: true });
});

it("detects a stale or failed run even when the cron job exists", async () => {
  await asUser(
    db,
    admin,
    async () => {
      expect(
        (await db.query("select status from admin_product_scheduler_health()")).rows[0],
      ).toEqual({ status: "stale" });
      await db.exec("reset role");
      await db.query("update product_scheduler_heartbeat set last_failed_at=now()");
      await db.exec("set local role authenticated");
      expect(
        (await db.query("select status from admin_product_scheduler_health()")).rows[0],
      ).toEqual({ status: "failed" });
      await db.exec("reset role");
      await db.query("update cron.job set schedule='0 0 * * *'");
      await db.exec("set local role authenticated");
      expect(
        (await db.query("select status from admin_product_scheduler_health()")).rows[0],
      ).toEqual({ status: "missing" });
    },
    async () => {
      await db.exec(`create schema cron;
      create table cron.job(jobname text, active boolean, command text, schedule text, database text);
      create function cron.schedule(text,text,text) returns bigint language sql as 'select 1::bigint';
      insert into cron.job values ('lottorunners-product-maintenance', true, 'select public.run_product_maintenance();', '*/15 * * * *', current_database());
      update product_scheduler_heartbeat set last_success_at=now()-interval '1 hour';`);
    },
  );
});

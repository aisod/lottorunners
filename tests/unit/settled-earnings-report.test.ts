import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const customer = {
  id: "00000000-0000-4000-8000-0000000000b1",
  email: "earnings-customer@example.test",
};
const runner = {
  id: "00000000-0000-4000-8000-0000000000b2",
  email: "earnings-runner@example.test",
};
const other = { id: "00000000-0000-4000-8000-0000000000b3", email: "earnings-other@example.test" };
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  for (const user of [customer, runner, other])
    await createAuthUser(db, user, { roles: "customer" });
  for (const id of ["settled-job", "unpaid-job", "refunded-job", "cent-job", "different-rate"]) {
    await db.query("insert into marketplace_jobs(id,payload) values($1,$2)", [
      id,
      { customerEmail: customer.email, runnerId: runner.email, status: "completed" },
    ]);
  }
  await db.query(
    "insert into payments(job_id,customer_email,ref,payment_type,amount_nad,status,verified_at) values ('settled-job',$1,'settled-ref','full',100,'completed',now()),('refunded-job',$1,'refunded-ref','full',40,'refunded',now())",
    [customer.email],
  );
});
afterAll(async () => db?.close());

it("includes signed, verified history only for the signed-in runner", async () => {
  await asUser(db, runner, async () => {
    await expect(db.query("select * from my_settled_runner_payments()")).rejects.toThrow(
      /permission denied/i,
    );
  });
  await asUser(db, runner, async () => {
    await db.exec("reset role");
    const rows = (
      await db.query<{ job_id: string; gross_nad: string; runner_nad: string }>(
        "select * from my_settled_runner_payments()",
      )
    ).rows;
    expect(rows.map((row) => [row.job_id, Number(row.gross_nad), Number(row.runner_nad)])).toEqual(
      expect.arrayContaining([
        ["settled-job", 100, 66.67],
        ["refunded-job", 40, 26.67],
        ["refunded-job", -40, -26.67],
      ]),
    );
    expect(rows).toHaveLength(3);
    const summary = (
      await db.query<{ today_nad: string; week_nad: string; month_nad: string }>(
        "select * from my_settled_runner_summary()",
      )
    ).rows[0];
    expect(Number(summary.today_nad)).toBe(66.67);
    expect(Number(summary.week_nad)).toBe(66.67);
    expect(Number(summary.month_nad)).toBe(66.67);
  });
  await asUser(db, other, async () => {
    await db.exec("reset role");
    expect((await db.query("select * from my_settled_runner_payments()")).rows).toEqual([]);
  });
});

it("sums rounded detail for two one-cent instalments", async () => {
  await asUser(
    db,
    runner,
    async () => {
      await db.exec("reset role");
      const rows = await db.query<{ runner_nad: string }>(
        "select * from my_settled_runner_payments() where job_id = 'cent-job'",
      );
      expect(rows.rows.map((row) => Number(row.runner_nad))).toEqual([0.01, 0.01]);
      const total = await db.query<{ total_nad: string }>(
        "select * from my_settled_runner_summary()",
      );
      expect(Number(total.rows[0].total_nad)).toBe(66.69);
    },
    () =>
      db
        .query(
          "insert into payments(job_id,customer_email,ref,payment_type,amount_nad,status,verified_at) values ('cent-job',$1,'cent-first','first_half',0.01,'completed',now()),('cent-job',$1,'cent-second','second_half',0.01,'completed',now())",
          [customer.email],
        )
        .then(() => {}),
  );
});

it("keeps the job's commission after the policy changes", async () => {
  await asUser(
    db,
    runner,
    async () => {
      await db.exec("reset role");
      const result = await db.query<{ runner_nad: string }>(
        "select * from my_settled_runner_payments() where job_id = 'rate-snapshot'",
      );
      expect(Number(result.rows[0].runner_nad)).toBe(75);
    },
    async () => {
      await db.exec(`
      update platform_policy_internal.platform_policy_versions
        set settings = jsonb_set(settings, '{commissionBps}', '2500') where version = 1;
      insert into marketplace_jobs(id,payload)
        select 'rate-snapshot', payload from marketplace_jobs where id = 'different-rate';
      update platform_policy_internal.platform_policy_versions
        set settings = jsonb_set(settings, '{commissionBps}', '4000') where version = 1;
    `);
      await db.query(
        "insert into payments(job_id,customer_email,ref,payment_type,amount_nad,status,verified_at) values ('rate-snapshot',$1,'rate-ref','full',100,'completed',now())",
        [customer.email],
      );
    },
  );
});

import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const customer = { id: "00000000-0000-4000-8000-000000000031", email: "owner@example.test" };
const runner = { id: "00000000-0000-4000-8000-000000000032", email: "runner@example.test" };
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase(async (database, file) => {
    if (file === "20261215100000_job_notifications.sql") {
      await database.exec(
        readFileSync("supabase/migrations/20261215100000_job_notifications.sql", "utf8"),
      );
    }
  });
  await createAuthUser(db, customer, { roles: "customer" });
  await createAuthUser(db, runner, { roles: "customer,runner" });
});
afterAll(async () => db.close());

it("publishes once and handles real job transitions without duplicating updates", async () => {
  const publication = await db.query(
    "select * from pg_publication_tables where pubname='supabase_realtime' and tablename='notifications'",
  );
  expect(publication.rows).toHaveLength(1);
  await db.query("insert into public.marketplace_jobs(id,payload) values ('order', $1)", [
    { customerEmail: "  OWNER@example.test ", businessId: customer.email, status: "pending" },
  ]);
  for (const status of [
    "accepted",
    "en_route",
    "arrived",
    "in_progress",
    "completed",
    "completed",
  ]) {
    await db.query(
      "update public.marketplace_jobs set payload = payload || $1::jsonb where id='order'",
      [{ runnerId: runner.email, status }],
    );
  }
  const result = await db.query<{ user_id: string; title: string }>(
    "select user_id,title from public.notifications where body='Booking order'",
  );
  expect(
    result.rows
      .filter((r) => r.user_id === customer.id)
      .map((r) => r.title)
      .sort(),
  ).toEqual(
    [
      "Booking request submitted",
      "Runner accepted your job",
      "Runner is on the way",
      "Runner has arrived",
      "Job started",
      "Job completed",
    ].sort(),
  );
  expect(result.rows.filter((r) => r.user_id === runner.id).map((r) => r.title)).toEqual([
    "Job assigned to you",
  ]);
});

it("assigns on insert and alerts the business and previous runner on cancellation", async () => {
  await db.query("insert into public.marketplace_jobs(id,payload) values ('batch', $1)", [
    { businessEmail: customer.email, runnerEmail: runner.email, status: "accepted" },
  ]);
  await db.query("update public.marketplace_jobs set payload = $1 where id='batch'", [
    { businessEmail: customer.email, status: "cancelled" },
  ]);
  const result = await db.query<{ user_id: string }>(
    "select user_id from public.notifications where body='Booking batch' and title='Job cancelled'",
  );
  expect(result.rows.map((r) => r.user_id).sort()).toEqual([customer.id, runner.id]);
  expect(
    (
      await db.query(
        "select id from public.notifications where body='Booking batch' and title='Job assigned to you'",
      )
    ).rows,
  ).toHaveLength(1);
});

it("restricts reads and mark-read to the recipient and prevents rewriting alerts", async () => {
  await asUser(
    db,
    customer,
    async () => {
      expect(
        (await db.query("select id from public.notifications where user_id=$1", [runner.id])).rows,
      ).toEqual([]);
      expect(
        (
          await db.query(
            "update public.notifications set read_at=now() where user_id=$1 returning id",
            [runner.id],
          )
        ).rows,
      ).toEqual([]);
      expect(
        (await db.query("update public.notifications set read_at=now() returning id")).rows.length,
      ).toBeGreaterThan(0);
      await expect(db.query("update public.notifications set title='Forged'")).rejects.toThrow(
        /permission denied/,
      );
    },
    async () => {
      await db.query("insert into public.notifications(user_id,title) values ($1,'A'),($2,'B')", [
        customer.id,
        runner.id,
      ]);
    },
  );
});

it("keeps the job write if an inbox insert fails", async () => {
  await db.exec("begin");
  try {
    await db.exec(
      "alter table public.notifications add constraint reject_notice check (false) not valid",
    );
    const saved = await db.query(
      "insert into public.marketplace_jobs(id,payload) values ('new', $1) returning id",
      [{ customerId: customer.email, status: "accepted" }],
    );
    expect(saved.rows).toEqual([{ id: "new" }]);
    expect(
      (await db.query("select id from public.notifications where body='Booking new'")).rows,
    ).toEqual([]);
  } finally {
    await db.exec("rollback");
  }
});

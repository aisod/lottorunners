import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const runner = {
  id: "00000000-0000-4000-8000-0000000000c1",
  email: "tracking-runner@example.test",
};
const customer = {
  id: "00000000-0000-4000-8000-0000000000c2",
  email: "tracking-customer@example.test",
};
const business = {
  id: "00000000-0000-4000-8000-0000000000c3",
  email: "tracking-business@example.test",
};
const stranger = {
  id: "00000000-0000-4000-8000-0000000000c4",
  email: "tracking-stranger@example.test",
};
const admin = {
  id: "00000000-0000-4000-8000-0000000000c5",
  email: "tracking-admin@example.test",
};
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase(async (database, file) => {
    if (file === "20261217010000_job_scoped_runner_locations.sql") {
      await database.query("insert into runner_locations(runner_id, lat, lng) values($1,-22,17)", [
        runner.email,
      ]);
    }
  });
  for (const user of [runner, customer, business, stranger, admin])
    await createAuthUser(db, user, { roles: "customer" });
  await db.query(
    "update profiles set roles = array['admin'], primary_role = 'admin' where id = $1",
    [admin.id],
  );
  await db.query("insert into marketplace_jobs(id,payload) values($1,$2)", [
    "tracking-job",
    {
      runnerId: runner.email,
      customerEmail: customer.email,
      businessEmail: business.email,
      status: "accepted",
    },
  ]);
});

it("includes the active job and measured accuracy when mobile publishes", () => {
  const source = readFileSync("apps/mobile/src/location.ts", "utf8");
  expect(source).toContain("job_id: jobId");
  expect(source).toContain("accuracy: coords.accuracy");
  expect(source).toContain("recorded_at:");
});

it("sends web locations only for an active job with measurement metadata", () => {
  const publisher = readFileSync("src/lib/use-runner-location-publisher.ts", "utf8");
  const remote = readFileSync("src/lib/supabase/runner-locations-remote.ts", "utf8");
  expect(publisher).toContain("subscribeToJobs");
  expect(publisher).not.toContain("online || activeJob");
  expect(remote).toContain("job_id: jobId");
  expect(remote).toContain("recorded_at:");
});
afterAll(async () => db?.close());

it("limits locations to the assigned active job and its participants", async () => {
  expect((await db.query("select * from runner_locations")).rows).toHaveLength(0);
  const publish = () =>
    db.query(
      `insert into runner_locations(runner_id,job_id,lat,lng,accuracy,recorded_at)
     values($1,$2,-22,17,10,now()) on conflict (runner_id)
     do update set job_id=excluded.job_id, recorded_at=excluded.recorded_at`,
      [runner.email, "tracking-job"],
    );
  await asUser(db, runner, publish);
  await publish();
  for (const user of [runner, customer, business, admin]) {
    await asUser(db, user, async () =>
      expect((await db.query("select * from runner_locations")).rows).toHaveLength(1),
    );
  }
  await asUser(db, stranger, async () =>
    expect((await db.query("select * from runner_locations")).rows).toHaveLength(0),
  );
  await asUser(db, stranger, async () => {
    await expect(
      db.query(
        "insert into runner_locations(runner_id,job_id,lat,lng,recorded_at) values($1,$2,-22,17,now())",
        [stranger.email, "tracking-job"],
      ),
    ).rejects.toThrow();
  });
  await db.query(
    "update marketplace_jobs set payload = jsonb_set(payload, '{status}', '\"completed\"') where id = 'tracking-job'",
  );
  expect((await db.query("select * from runner_locations")).rows).toHaveLength(0);
  await asUser(db, runner, async () => {
    await expect(
      db.query(
        "insert into runner_locations(runner_id,job_id,lat,lng,accuracy,recorded_at) values($1,$2,-22,17,10,now())",
        [runner.email, "tracking-job"],
      ),
    ).rejects.toThrow();
  });
});

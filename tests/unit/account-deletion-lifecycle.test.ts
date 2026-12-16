import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const user = { id: "00000000-0000-4000-8000-000000000083", email: "lifecycle@example.test" };
const retryUser = { id: "00000000-0000-4000-8000-000000000084", email: "retry@example.test" };
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, user, { roles: "customer" });
  await createAuthUser(db, retryUser, { roles: "customer" });
});

it("records a failed lease and permits retry without advancing the step", async () => {
  await db.query("insert into account_deletion_requests(user_id) values ($1)", [retryUser.id]);
  const claim = (
    await db.query<{ id: string; claim_id: string }>("select * from claim_account_deletion('test')")
  ).rows[0];
  expect(
    (
      await db.query<{ ok: boolean }>("select fail_account_deletion($1,$2,$3) ok", [
        claim.id,
        claim.claim_id,
        "temporary failure",
      ])
    ).rows[0].ok,
  ).toBe(true);
  expect(
    (
      await db.query("select status, step, last_error from account_deletion_requests where id=$1", [
        claim.id,
      ])
    ).rows[0],
  ).toEqual({ status: "retry_needed", step: 0, last_error: "temporary failure" });
  expect((await db.query("select step from claim_account_deletion('test')")).rows[0]).toEqual({
    step: 0,
  });
});
afterAll(async () => db?.close());

it("captures a unique case and retention durations at request time", async () => {
  await asUser(db, user, async () => {
    await db.query("select * from request_account_deletion(true)");
    await db.exec("reset role");
    await db.exec(`
        with next_version as (
          insert into platform_policy_internal.platform_policy_versions(version, schema_version, settings, reason)
          select 2, 1, jsonb_set(settings, '{operationalRetentionDays}', '90'::jsonb), 'Test policy change'
          from platform_policy_internal.platform_policy_versions where version = 1 returning id
        ) update platform_policy_internal.platform_policy_current
          set version_id = (select id from next_version);
      `);
    const result = await db.query<{
      case_id: string;
      operational_retention_days: number;
      financial_retention_days: number;
    }>(
      "select case_id, operational_retention_days, financial_retention_days from account_deletion_requests where user_id = $1",
      [user.id],
    );
    expect(result.rows[0].case_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(result.rows[0].operational_retention_days).toBe(30);
    expect(result.rows[0].financial_retention_days).toBe(365);
  });
});

it("keeps retention pending after auth removal and starts both clocks at closure", async () => {
  await db.query("insert into account_deletion_requests(user_id) values ($1)", [user.id]);
  for (let step = 0; step < 3; step++) {
    const claim = (
      await db.query<{ id: string; claim_id: string }>(
        "select * from claim_account_deletion('test')",
      )
    ).rows[0];
    if (step === 2) await db.query("delete from auth.users where id = $1", [user.id]);
    expect(
      (
        await db.query<{ ok: boolean }>("select advance_account_deletion($1,$2,$3) ok", [
          claim.id,
          claim.claim_id,
          step,
        ])
      ).rows[0].ok,
    ).toBe(true);
  }
  const result = await db.query<{
    status: string;
    operational_days: number;
    financial_days: number;
  }>(
    "select status, (extract(epoch from (operational_expires_at - closed_at))/86400)::integer operational_days, (extract(epoch from (financial_expires_at - closed_at))/86400)::integer financial_days from account_deletion_requests where user_id is null",
  );
  expect(result.rows[0]).toMatchObject({
    status: "account_removed_retention_pending",
    operational_days: 30,
    financial_days: 365,
  });
});

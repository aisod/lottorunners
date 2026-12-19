import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMigratedDatabase, type TestDatabase } from "../helpers/pglite-supabase";

let db: TestDatabase;
describe("A7 payment safeguards", () => {
  beforeAll(async () => { db = await createMigratedDatabase(); }, 60000);
  afterAll(async () => { await db?.close(); });
  it("defaults online payments to disabled", async () => {
    const result = await db.query<{ value: string }>("select value from public.app_config where key='onlinePaymentsEnabled'");
    expect(result.rows[0].value).toBe("false");
  });
  it("preserves the fare when applying a package", async () => {
    const result = await db.query<{ definition: string }>("select pg_get_functiondef('public.use_package_booking(uuid,text)'::regprocedure) definition");
    expect(result.rows[0].definition).not.toContain('"estimatedFare":0');
    expect(result.rows[0].definition).toContain('prepaid_package');
  });
  it("checks balance when approving and paying", async () => {
    const result = await db.query<{ definition: string }>("select pg_get_functiondef('public.withdrawal_requests_before_update()'::regprocedure) definition");
    expect(result.rows[0].definition).toContain('balance_changed');
    expect(result.rows[0].definition).toContain("'approved', 'paid'");
  });
});

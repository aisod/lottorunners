import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const customer = { id: "00000000-0000-4000-8000-000000000051", email: "customer@example.test" };
const admin = { id: "00000000-0000-4000-8000-000000000052", email: "admin@example.test" };
const manager = { id: "00000000-0000-4000-8000-000000000053", email: "manager@example.test" };
let db: TestDatabase;

const pricing = (platformFeePercent: unknown, baseFare = 30) =>
  JSON.stringify({ platformFeePercent, ride: { baseFare } });

function upsert(key: string, value: string | null) {
  return db.query("select public.admin_upsert_app_config($1, $2)", [key, value]);
}

// asUser rolls back, so read the stored value inside the same transaction.
async function storedValue(key = "marketplace_pricing") {
  await db.exec("reset role");
  const { rows } = await db.query<{ value: string }>(
    "select value from public.app_config where key = $1",
    [key],
  );
  return rows[0]?.value;
}

async function actAs(user: { id: string; email: string }) {
  await db.exec("set local role authenticated");
  await db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({ sub: user.id, email: user.email, role: "authenticated" }),
  ]);
}

beforeAll(async () => {
  db = await createMigratedDatabase();
  for (const user of [customer, admin, manager]) {
    await createAuthUser(db, user, { roles: "customer" });
  }
  for (const user of [admin, manager]) {
    await db.query("update public.profiles set roles = array['admin','customer'] where id = $1", [
      user.id,
    ]);
  }
  await db.query("insert into platform_policy_internal.managers (user_id) values ($1)", [
    manager.id,
  ]);
  await db.query(
    "insert into public.app_config (key, value) values ('marketplace_pricing', $1) on conflict (key) do update set value = excluded.value",
    [pricing(33.33)],
  );
});

afterAll(async () => db?.close());

describe("admin_upsert_app_config and the commission", () => {
  it("rejects a commission that differs from the published policy", async () => {
    const before = await storedValue();
    await expect(
      asUser(db, admin, () => upsert("marketplace_pricing", pricing(20))),
    ).rejects.toMatchObject({
      code: "42501",
    });
    expect(await storedValue()).toBe(before);
  });

  it("accepts price edits that carry the policy commission", async () => {
    const stored = await asUser(db, admin, async () => {
      await upsert("marketplace_pricing", pricing(33.33, 41));
      return storedValue();
    });
    expect(JSON.parse(stored!).ride.baseFare).toBe(41);
  });

  it("accepts price edits that do not mention a commission", async () => {
    const value = JSON.stringify({ ride: { baseFare: 42 } });
    const stored = await asUser(db, admin, async () => {
      await upsert("marketplace_pricing", value);
      return storedValue();
    });
    expect(stored).toBe(value);
  });

  it("follows a newly published commission", async () => {
    const stored = await asUser(db, manager, async () => {
      const { rows } = await db.query<{
        value: { version: number; values: Record<string, unknown> };
      }>("select public.get_effective_platform_policy() as value");
      const { version, values } = rows[0].value;
      await db.query("select public.publish_platform_policy($1, $2, $3)", [
        version,
        { ...values, commissionBps: 2800 },
        "Lower the commission",
      ]);
      await actAs(admin);
      await db.exec("savepoint stale");
      await expect(upsert("marketplace_pricing", pricing(33.33))).rejects.toMatchObject({
        code: "42501",
      });
      await db.exec("rollback to savepoint stale");
      await upsert("marketplace_pricing", pricing(28, 43));
      return storedValue();
    });
    expect(JSON.parse(stored!).platformFeePercent).toBe(28);
  });

  it.each([
    ["a string", pricing("28")],
    ["null", pricing(null)],
  ])("rejects a commission that is %s", async (_label, value) => {
    await expect(
      asUser(db, admin, () => upsert("marketplace_pricing", value)),
    ).rejects.toMatchObject({
      code: "42501",
    });
  });

  it.each([
    ["invalid JSON", "{not json"],
    ["an array", "[]"],
    ["an empty value", ""],
  ])("rejects pricing configuration that is %s", async (_label, value) => {
    await expect(
      asUser(db, admin, () => upsert("marketplace_pricing", value)),
    ).rejects.toMatchObject({
      code: "22023",
    });
  });

  it("does not touch other settings keys", async () => {
    const value = JSON.stringify({ maintenanceWindow: true });
    const stored = await asUser(db, admin, async () => {
      await upsert("admin_platform_settings", value);
      return storedValue("admin_platform_settings");
    });
    expect(stored).toBe(value);
  });

  it("still refuses customers", async () => {
    const before = await storedValue();
    await expect(
      asUser(db, customer, () => upsert("marketplace_pricing", pricing(28))),
    ).rejects.toThrow(/Admin role required/);
    expect(await storedValue()).toBe(before);
  });
});

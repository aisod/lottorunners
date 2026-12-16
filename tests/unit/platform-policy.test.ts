import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
  type TestUser,
} from "../helpers/pglite-supabase";

const customer = { id: "00000000-0000-4000-8000-000000000041", email: "customer@example.test" };
const admin = { id: "00000000-0000-4000-8000-000000000042", email: "admin@example.test" };
const manager = { id: "00000000-0000-4000-8000-000000000043", email: "manager@example.test" };
const second = { id: "00000000-0000-4000-8000-000000000044", email: "editor@example.test" };
type Values = Record<string, string | number | boolean>;
type Version = { id: string; version: number; values: Values; effectiveAt: string };
type Editor = { current: Version; draft: { baseVersion: number; values: Values } | null };
let db: TestDatabase;

async function current() {
  const result = await db.query<{ value: Version }>(
    "select public.get_effective_platform_policy() as value",
  );
  return result.rows[0].value;
}

async function publish(base: number, values: Values, reason = "Test policy update") {
  const result = await db.query<{ value: Version }>(
    "select public.publish_platform_policy($1, $2, $3) as value",
    [base, values, reason],
  );
  return result.rows[0].value;
}

async function editor() {
  const result = await db.query<{ value: Editor }>(
    "select public.load_platform_policy_editor() as value",
  );
  return result.rows[0].value;
}

async function switchEditor(user: TestUser) {
  await db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({ sub: user.id, email: user.email, role: "authenticated" }),
  ]);
}

beforeAll(async () => {
  db = await createMigratedDatabase();
  for (const user of [customer, admin, manager, second]) {
    await createAuthUser(db, user, { roles: "customer" });
  }
  for (const user of [admin, manager, second]) {
    await db.query("update public.profiles set roles = array['admin','customer'] where id = $1", [
      user.id,
    ]);
  }
  await db.query("insert into platform_policy_internal.managers (user_id) values ($1), ($2)", [
    manager.id,
    second.id,
  ]);
});

afterAll(async () => db?.close());

it.each([
  [25.125, 2513, 25.125],
  [{ invalid: "non-numeric setting" }, 3333, null],
])("imports legacy commission %j without editing prices", async (legacy, bps, audited) => {
  const pricing = JSON.stringify({ platformFeePercent: legacy, ride: { baseFare: 30 } });
  const migrated = await createMigratedDatabase(async (fixture, file) => {
    if (file === "20261216130000_platform_policy_versions.sql") {
      await fixture.query(
        "insert into public.app_config (key, value) values ('marketplace_pricing', $1)",
        [pricing],
      );
    }
  });
  try {
    const { rows } = await migrated.query(`select
      (public.get_effective_platform_policy()->'values'->>'commissionBps')::integer as basis_points,
      (select value from public.app_config where key = 'marketplace_pricing') as price_config,
      (select original_commission from platform_policy_internal.platform_policy_audit) as original`);
    expect(rows).toEqual([{ basis_points: bps, price_config: pricing, original: audited }]);
  } finally {
    await migrated.close();
  }
});

it("denies publishing to customers, ordinary admins, and revoked managers", async () => {
  const version = await current();
  for (const user of [customer, admin]) {
    await expect(asUser(db, user, () => publish(1, version.values))).rejects.toMatchObject({
      code: "42501",
    });
  }
  await expect(
    asUser(
      db,
      manager,
      () => publish(1, version.values),
      async () => {
        await db.query(
          "update platform_policy_internal.managers set revoked_at = now() where user_id = $1",
          [manager.id],
        );
      },
    ),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(
    asUser(db, admin, () =>
      db.query("insert into platform_policy_internal.managers (user_id) values ($1)", [admin.id]),
    ),
  ).rejects.toMatchObject({ code: "42501" });
  expect(await current()).toEqual(version);
});

it("validates inputs on the database side", async () => {
  const { values } = await current();
  expect(values.commissionBps).toBe(3333);
  const invalid: Values[] = [
    { ...values, commissionBps: 10_001 },
    { ...values, commissionBps: 1.5 },
    { ...values, issuerName: "   " },
    { ...values, operationalRetentionDays: 40, financialRetentionDays: 30 },
    { ...values, fullPaymentEnabled: false, splitPaymentEnabled: false },
    { ...values, fullPaymentEnabled: false, splitPaymentEnabled: true },
    { ...values, unexpectedSetting: true },
  ];
  for (const change of invalid) {
    await expect(asUser(db, manager, () => publish(1, change))).rejects.toMatchObject({
      code: "22023",
    });
  }
  await expect(asUser(db, manager, () => publish(1, values, "   "))).rejects.toMatchObject({
    code: "22023",
  });
});

it("keeps drafts private and publishes or restores by creating new versions", async () => {
  await asUser(db, manager, async () => {
    const start = await current();
    const proposal = { ...start.values, commissionBps: 2800, busCheckoutCutoffMinutes: 0 };
    await db.query("select public.save_platform_policy_draft($1, $2)", [start.version, proposal]);
    expect((await editor()).draft).toMatchObject({ baseVersion: 1, values: proposal });
    expect(await current()).toEqual(start);

    await switchEditor(second);
    expect((await editor()).draft).toBeNull();
    await switchEditor(manager);
    const updated = await publish(start.version, proposal);
    expect(await current()).toEqual({
      ...start,
      id: updated.id,
      version: 2,
      values: proposal,
      effectiveAt: updated.effectiveAt,
    });

    const { rows } = await db.query<{ value: Version }>(
      "select public.get_platform_policy_version(1) as value",
    );
    expect(rows[0].value).toEqual(start);
    const restored = await publish(updated.version, rows[0].value.values, "Restore version one");
    expect(restored).toMatchObject({ version: 3, values: start.values });
    expect(restored.id).not.toEqual(start.id);
    expect(restored.id).not.toEqual(updated.id);

    await db.exec("reset role");
    const audit = await db.query(
      `select actor_id, old_version_id, new_version_id, changed_keys
       from platform_policy_internal.platform_policy_audit where new_version_id = $1`,
      [updated.id],
    );
    expect(audit.rows).toEqual([
      {
        actor_id: manager.id,
        old_version_id: start.id,
        new_version_id: updated.id,
        changed_keys: ["busCheckoutCutoffMinutes", "commissionBps"],
      },
    ]);
  });
});

it("rejects a second editor publishing from the original version", async () => {
  await expect(
    asUser(db, manager, async () => {
      const start = await current();
      await publish(start.version, { ...start.values, commissionBps: 2800 });
      await switchEditor(second);
      return publish(start.version, { ...start.values, commissionBps: 2900 });
    }),
  ).rejects.toMatchObject({ code: "40001" });
});

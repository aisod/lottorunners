import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
  type TestUser,
} from "../helpers/pglite-supabase";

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
    db = await createMigratedDatabase();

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

  it("stores the name supplied for a new business profile", async () => {
    const business: TestUser = {
      id: "00000000-0000-4000-8000-000000000010",
      email: "business-name@test.local",
    };
    await createAuthUser(db, business, {
      roles: "customer,business",
      primary_role: "business",
      display_name: "Example Company",
    });
    const profile = await db.query("select display_name from public.profiles where id = $1", [
      business.id,
    ]);
    expect(profile.rows).toEqual([{ display_name: "Example Company" }]);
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

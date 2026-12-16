import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { processDeletionStep } from "../../src/lib/account-deletion-worker.server";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const user = { id: "00000000-0000-4000-8000-000000000071", email: "delete-test@example.test" };
const other = { id: "00000000-0000-4000-8000-000000000072", email: "other-test@example.test" };
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, user, { roles: "customer" });
  await createAuthUser(db, other, { roles: "customer" });
});
afterAll(async () => db?.close());

it("derives the account from the session, deduplicates requests and sends open trips to review", async () => {
  await asUser(
    db,
    user,
    async () => {
      const result = () => db.query("select * from request_account_deletion(true)");
      const first = (await result()).rows;
      expect(first).toHaveLength(1);
      expect(first[0]).toMatchObject({ status: "review" });
      expect((await result()).rows).toEqual(first);
      expect((await db.query("select user_id from account_deletion_requests")).rows).toEqual([
        { user_id: user.id },
      ]);
      await expect(db.query("select * from claim_account_deletion('approved')")).rejects.toThrow(
        /permission denied/,
      );
    },
    () =>
      db
        .query("insert into marketplace_jobs(id,payload) values ('open-deletion-trip',$1)", [
          { customerEmail: user.email, status: "pending" },
        ])
        .then(() => undefined),
  );
  await asUser(db, other, async () => {
    expect((await db.query("select id, status from account_deletion_requests")).rows).toEqual([]);
  });
});

it("reclaims an interrupted cleanup step without advancing it twice", async () => {
  await db.query("insert into account_deletion_requests(user_id) values($1)", [user.id]);
  const requests = {
    async claim(version: string) {
      return (
        await db.query<{ id: string; user_id: string; claim_id: string; step: 0 | 1 | 2 }>(
          "select * from claim_account_deletion($1)",
          [version],
        )
      ).rows[0];
    },
    async advance(claim: { id: string; claim_id: string; step: number }) {
      return (
        await db.query<{ advanced: boolean }>(
          "select advance_account_deletion($1,$2,$3) advanced",
          [claim.id, claim.claim_id, claim.step],
        )
      ).rows[0].advanced;
    },
  };
  const freezeAccount = vi.fn(async () => {});
  const applyRetention = vi.fn(async () => {}).mockRejectedValueOnce(Error("interrupted"));
  const removeAuthAccount = vi.fn(async (id: string) => {
    await db.query("delete from auth.users where id=$1", [id]);
  });
  const policy = {
    version: "synthetic-approved",
    freezeAccount,
    applyRetention,
    removeAuthAccount,
  };
  expect(await processDeletionStep(requests, policy)).toBe(true);
  await expect(processDeletionStep(requests, policy)).rejects.toThrow("interrupted");
  expect(await processDeletionStep(requests, policy)).toBe(false);
  await db.exec("update account_deletion_requests set claim_until=now()-interval '1 minute'");
  expect(await processDeletionStep(requests, policy)).toBe(true);
  expect(freezeAccount).toHaveBeenCalledTimes(1);
  expect(applyRetention).toHaveBeenCalledTimes(2);
  expect(removeAuthAccount).not.toHaveBeenCalled();
  expect((await db.query("select id from auth.users where id=$1", [user.id])).rows).toEqual([
    { id: user.id },
  ]);
  expect(await processDeletionStep(requests, policy)).toBe(true);
  expect((await db.query("select id from auth.users where id=$1", [user.id])).rows).toEqual([]);
  expect((await db.query("select id from auth.users where id=$1", [other.id])).rows).toEqual([
    { id: other.id },
  ]);
  expect(
    (await db.query("select status, user_id, step from account_deletion_requests")).rows,
  ).toEqual([{ status: "account_removed_retention_pending", user_id: null, step: 3 }]);
});

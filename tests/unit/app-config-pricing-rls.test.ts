import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const customer = { id: "00000000-0000-4000-8000-000000000095", email: "pricing@example.test" };
let db: TestDatabase;

beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, customer, { roles: "customer" });
  await db.query(
    "insert into public.app_config (key, value) values ($1, $2), ($3, $4) on conflict (key) do update set value = excluded.value",
    ["marketplace_pricing", "test pricing", "private_setting", "private value"],
  );
});

afterAll(async () => db?.close());

it("allows a customer to read pricing while keeping other settings private", async () => {
  await asUser(db, customer, async () => {
    expect((await db.query("select key from public.app_config order by key")).rows).toEqual([
      { key: "marketplace_pricing" },
    ]);
  });
});

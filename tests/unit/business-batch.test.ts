import { afterAll, beforeAll, expect, it } from "vitest";
import { parseBusinessCsv, parseBusinessStops } from "../../apps/mobile/src/business-batch";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const business = { id: "00000000-0000-4000-8000-000000000174", email: "batch@example.test" };
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, business, { roles: "business" });
});
afterAll(async () => db?.close());

it("preserves quoted stops and identifies physical row numbers", () => {
  const result = parseBusinessCsv(
    'address,notes\r\n"Main Street, Windhoek","call\r\nfirst"\r\n\r\nA,test',
  );
  expect(result.stops).toEqual([
    { address: "Main Street, Windhoek", notes: "call\nfirst", row: 2 },
  ]);
  expect(result.errors).toEqual([{ row: 5, message: expect.stringMatching(/full address/i) }]);
  expect(parseBusinessCsv('address,notes\n"Unclosed').errors[0].row).toBe(2);
  expect(
    parseBusinessStops([
      { address: "Windhoek", notes: "" },
      { address: "", notes: "" },
    ]).errors,
  ).toEqual([{ row: 2, message: expect.stringMatching(/full address/i) }]);
});

it("returns the original job on retry without overwriting its status or creating another event", async () => {
  await asUser(db, business, async () => {
    const key = "batch-test-1234";
    const payload = {
      batchName: "Dispatch",
      serviceType: "delivery",
      pickup: { lat: -22.56, lng: 17.08 },
      batchStops: [{ address: "Windhoek", coord: { lat: -22.55, lng: 17.08 } }],
    };
    const submit = (job: typeof payload) =>
      db.query<{ payload: Record<string, unknown> }>(
        "select payload from submit_business_batch($1,$2)",
        [key, job],
      );
    const first = (await submit(payload)).rows[0].payload;
    await db.exec("reset role");
    await db.query(
      "update marketplace_jobs set payload=payload || jsonb_build_object('status','accepted','runnerId',$2::text) where id=$1",
      [first.id, business.email],
    );
    await db.exec("set local role authenticated");
    expect((await submit({ ...payload, batchName: "Changed" })).rows[0].payload).toMatchObject({
      id: first.id,
      batchName: "Dispatch",
      status: "accepted",
    });
    expect((await db.query("select id from marketplace_jobs")).rows).toHaveLength(1);
    expect(
      (await db.query("select id from notifications where title='Booking request submitted'")).rows,
    ).toHaveLength(1);
  });
});

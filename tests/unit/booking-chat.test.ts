import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const customer = { id: "00000000-0000-4000-8000-000000000051", email: "chat-owner@example.test" };
const runner = { id: "00000000-0000-4000-8000-000000000052", email: "chat-runner@example.test" };
const replacement = { id: "00000000-0000-4000-8000-000000000053", email: "chat-next@example.test" };
const request = "00000000-0000-4000-8000-000000000054";
const photoRequest = "00000000-0000-4000-8000-000000000055";
let db: TestDatabase;

async function thread() {
  const result = await db.query<{ id: string }>("select open_booking_chat('chat-booking') id");
  return result.rows[0].id;
}

beforeAll(async () => {
  db = await createMigratedDatabase();
  for (const user of [customer, runner, replacement]) {
    await createAuthUser(db, user, { roles: "customer" });
  }
  await db.query("insert into marketplace_jobs(id, payload) values('chat-booking', $1)", [
    { customerEmail: customer.email, runnerId: runner.email, status: "accepted" },
  ]);
});

afterAll(async () => db?.close());

it("deduplicates sends and binds history and report controls to the exact assignment", async () => {
  await asUser(db, customer, async () => {
    const id = await thread();
    const send = () => db.query("select send_booking_chat($1, $2, 'text', 'Hello')", [id, request]);
    expect(await send()).toMatchObject({ affectedRows: 0 });
    await send();
    const history = () => db.query("select * from booking_chat_history($1, null)", [id]);
    expect((await history()).rows).toHaveLength(2);
    await db.query("select booking_chat_block($1)", [id]);
    await expect(
      db.query("select send_booking_chat($1, gen_random_uuid(), 'text', 'again')", [id]),
    ).rejects.toThrow(/blocked/i);
  });

  const original = await asUser(db, runner, thread);
  await asUser(db, replacement, async () => {
    expect(
      (await db.query("select * from booking_chat_history($1, null)", [original])).rows,
    ).toEqual([]);
    await expect(thread()).rejects.toThrow(/unavailable/i);
  });
  await db.query(
    "update marketplace_jobs set payload=payload || $1::jsonb where id='chat-booking'",
    [{ runnerId: replacement.email, status: "en_route" }],
  );
  await asUser(db, replacement, async () => {
    const id = await thread();
    expect(id).not.toBe(original);
    expect(
      (await db.query("select * from booking_chat_history($1, null)", [id])).rows,
    ).toHaveLength(1);
  });
  await asUser(db, runner, async () => {
    expect(
      (await db.query("select * from booking_chat_history($1, null)", [original])).rows,
    ).toEqual([]);
  });
});

it("limits photo reads to the assigned participants and rejects invalid shared locations", async () => {
  await db.query("insert into marketplace_jobs(id,payload) values('chat-photo-booking',$1)", [
    { customerEmail: customer.email, runnerId: replacement.email, status: "accepted" },
  ]);
  const assignment = await asUser(
    db,
    replacement,
    async () =>
      (await db.query<{ id: string }>("select open_booking_chat('chat-photo-booking') id")).rows[0]
        .id,
  );
  const path = assignment + "/" + customer.id + "/" + photoRequest + ".jpg";
  await asUser(
    db,
    replacement,
    async () => {
      const objects = await db.query("select name from storage.objects where name=$1", [path]);
      expect(objects.rows).toEqual([{ name: path }]);
      const result = await db.query<{ id: number }>(
        "select id from booking_chat_history($1,null) where kind='photo'",
        [assignment],
      );
      await db.query("select booking_chat_report($1,$2)", [assignment, result.rows[0].id]);
      await db.query("select booking_chat_report($1,$2)", [assignment, result.rows[0].id]);
      await db.exec("reset role");
      expect((await db.query("select message_id from booking_chat_reports")).rows).toHaveLength(1);
    },
    async () => {
      await db.query("insert into storage.objects values ('booking-chat-photos',$1)", [path]);
      await db.query("select set_config('request.jwt.claims',$1,true)", [
        JSON.stringify({ sub: customer.id }),
      ]);
      await db.query("select send_booking_chat($1,$2,'photo',$3)", [
        assignment,
        photoRequest,
        path,
      ]);
    },
  );
  await asUser(
    db,
    runner,
    async () => {
      expect(
        (await db.query("select name from storage.objects where name=$1", [path])).rows,
      ).toEqual([]);
    },
    async () => {
      await db.query("insert into storage.objects values ('booking-chat-photos',$1)", [path]);
    },
  );
  await asUser(
    db,
    replacement,
    async () => {
      await db.query(
        "select send_booking_chat($1,gen_random_uuid(),'location','-22.5609,17.0658')",
        [assignment],
      );
      const recent = await db.query<{ id: number; kind: string; body: string }>(
        "select id,kind,body from booking_chat_history($1,null)",
        [assignment],
      );
      expect(recent.rows).toHaveLength(30);
      expect(recent.rows[0]).toMatchObject({ kind: "location", body: "-22.5609,17.0658" });
      const older = await db.query("select id from booking_chat_history($1,$2)", [
        assignment,
        recent.rows[29].id,
      ]);
      expect(older.rows).toHaveLength(7);
      await expect(
        db.query("select send_booking_chat($1,gen_random_uuid(),'location','91,22')", [assignment]),
      ).rejects.toThrow(/invalid location/i);
    },
    async () => {
      await db.query(
        "insert into booking_chat_messages(thread_id,kind,body) select $1,'status','arrived' from generate_series(1,35)",
        [assignment],
      );
    },
  );
});

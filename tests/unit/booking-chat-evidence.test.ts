import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const customer = {
  id: "00000000-0000-4000-8000-000000000091",
  email: "evidence-customer@example.test",
};
const runner = {
  id: "00000000-0000-4000-8000-000000000092",
  email: "evidence-runner@example.test",
};
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, customer, { roles: "customer" });
  await createAuthUser(db, runner, { roles: "runner" });
});
afterAll(async () => db?.close());

it("deduplicates a report and preserves its evidence after either user and job are removed", async () => {
  await asUser(
    db,
    customer,
    async () => {
      const thread = (await db.query<{ id: string }>("select open_booking_chat('evidence-job') id"))
        .rows[0].id;
      const message = (
        await db.query<{ id: number }>(
          "select id from booking_chat_history($1,null) where body='reported message'",
          [thread],
        )
      ).rows[0].id;
      await db.query("select booking_chat_report_reason($1,$2,'harassment')", [thread, message]);
      await db.query("select booking_chat_report_reason($1,$2,'harassment')", [thread, message]);
      await db.query("select booking_chat_block($1)", [thread]);
      await db.exec("savepoint denied_check");
      await expect(db.query("select * from booking_chat_report_evidence")).rejects.toThrow(
        /permission denied/,
      );
      await db.exec("rollback to savepoint denied_check");
      await db.exec("reset role");
      expect(
        (await db.query("select message_id from booking_chat_report_evidence")).rows,
      ).toHaveLength(1);
      expect((await db.query("select reason from booking_chat_report_evidence")).rows[0]).toEqual({
        reason: "harassment",
      });
      await db.query("delete from auth.users where id in ($1,$2)", [customer.id, runner.id]);
      await db.query("delete from marketplace_jobs where id='evidence-job'");
      expect(
        (await db.query("select body, reporter_id, sender_id from booking_chat_report_evidence"))
          .rows,
      ).toEqual([{ body: "reported message", reporter_id: customer.id, sender_id: runner.id }]);
      expect(
        (await db.query("select blocker, blocked from booking_chat_block_evidence")).rows,
      ).toEqual([{ blocker: customer.id, blocked: runner.id }]);
    },
    async () => {
      await db.query("insert into marketplace_jobs(id,payload) values('evidence-job',$1)", [
        { customerEmail: customer.email, runnerId: runner.email, status: "accepted" },
      ]);
      const thread = (
        await db.query<{ id: string }>(
          "select id from booking_chat_threads where job_id='evidence-job'",
        )
      ).rows[0].id;
      await db.query(
        "insert into booking_chat_messages(thread_id,sender_id,kind,body) values ($1,$2,'text','reported message')",
        [thread, runner.id],
      );
    },
  );
});

it("applies a block across bookings for the same pair", async () => {
  await asUser(
    db,
    customer,
    async () => {
      const first = (await db.query<{ id: string }>("select open_booking_chat('pair-one') id"))
        .rows[0].id;
      const second = (await db.query<{ id: string }>("select open_booking_chat('pair-two') id"))
        .rows[0].id;
      await db.query("select booking_chat_block($1)", [first]);
      await expect(
        db.query("select send_booking_chat($1,gen_random_uuid(),'text','hello')", [second]),
      ).rejects.toThrow(/blocked/i);
    },
    async () => {
      for (const id of ["pair-one", "pair-two"]) {
        await db.query("insert into marketplace_jobs(id,payload) values($1,$2)", [
          id,
          { customerEmail: customer.email, runnerId: runner.email, status: "accepted" },
        ]);
      }
    },
  );
});

it("prevents deletion of a reported photo object after the source job is removed", async () => {
  await asUser(
    db,
    customer,
    async () => {
      const thread = (
        await db.query<{ id: string }>("select open_booking_chat('photo-evidence') id")
      ).rows[0].id;
      const message = (
        await db.query<{ id: number }>(
          "select id from booking_chat_history($1,null) where kind='photo'",
          [thread],
        )
      ).rows[0].id;
      await db.query("select booking_chat_report_reason($1,$2,'unsafe')", [thread, message]);
      await db.exec("reset role");
      await db.query("delete from marketplace_jobs where id='photo-evidence'");
      await expect(
        db.query(
          "delete from storage.objects where bucket_id='booking-chat-photos' and name='photo-fixture'",
        ),
      ).rejects.toThrow(/retained/i);
    },
    async () => {
      await db.query("insert into marketplace_jobs(id,payload) values('photo-evidence',$1)", [
        { customerEmail: customer.email, runnerId: runner.email, status: "accepted" },
      ]);
      const thread = (
        await db.query<{ id: string }>(
          "select id from booking_chat_threads where job_id='photo-evidence'",
        )
      ).rows[0].id;
      await db.query(
        "insert into storage.objects(bucket_id,name) values ('booking-chat-photos','photo-fixture')",
      );
      await db.query(
        "insert into booking_chat_messages(thread_id,sender_id,kind,body) values($1,$2,'photo','photo-fixture')",
        [thread, runner.id],
      );
    },
  );
});

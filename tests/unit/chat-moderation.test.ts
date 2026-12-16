import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const customer = {
  id: "00000000-0000-4000-8000-0000000000a1",
  email: "moderation-customer@example.test",
};
const runner = {
  id: "00000000-0000-4000-8000-0000000000a2",
  email: "moderation-runner@example.test",
};
const admin = {
  id: "00000000-0000-4000-8000-0000000000a3",
  email: "moderation-admin@example.test",
};
let db: TestDatabase;
let reported: number;
let unreported: number;
beforeAll(async () => {
  db = await createMigratedDatabase();
  for (const user of [customer, runner, admin])
    await createAuthUser(db, user, { roles: "customer" });
  await db.query("update profiles set roles=array['admin'] where id=$1", [admin.id]);
  for (const id of ["moderation-reported", "moderation-unreported"]) {
    await db.query("insert into marketplace_jobs(id,payload) values($1,$2)", [
      id,
      { customerEmail: customer.email, runnerId: runner.email, status: "accepted" },
    ]);
  }
  const a = (
    await db.query<{ id: string }>(
      "select id from booking_chat_threads where job_id='moderation-reported'",
    )
  ).rows[0].id;
  const b = (
    await db.query<{ id: string }>(
      "select id from booking_chat_threads where job_id='moderation-unreported'",
    )
  ).rows[0].id;
  await db.query(
    "insert into booking_chat_messages(thread_id,sender_id,kind,body) select $1,$2,'text','message ' || n from generate_series(1,15) n",
    [a, runner.id],
  );
  reported = (
    await db.query<{ id: number }>(
      "select id from booking_chat_messages where thread_id=$1 and body='message 8'",
      [a],
    )
  ).rows[0].id;
  unreported = (
    await db.query<{ id: number }>(
      "insert into booking_chat_messages(thread_id,sender_id,kind,body) values($1,$2,'text','private') returning id",
      [b, runner.id],
    )
  ).rows[0].id;
  await db.query("insert into booking_chat_reports(message_id,reporter_id) values($1,$2)", [
    reported,
    customer.id,
  ]);
});
afterAll(async () => db?.close());

it("allows an admin only the reported message and bounded context", async () => {
  await asUser(db, admin, async () => {
    const rows = (
      await db.query<{ body: string }>("select * from admin_chat_report_context($1,$2)", [
        reported,
        customer.id,
      ])
    ).rows;
    expect(rows).toHaveLength(11);
    expect(rows.map((row) => row.body)).toContain("message 8");
    expect(rows.map((row) => row.body)).not.toContain("private");
    await expect(
      db.query("select * from admin_chat_report_context($1,$2)", [unreported, customer.id]),
    ).rejects.toThrow(/report unavailable/i);
  });
});

it("denies report moderation to a non-admin", async () => {
  await asUser(db, runner, async () => {
    await expect(
      db.query("select * from admin_chat_report_context($1,$2)", [reported, customer.id]),
    ).rejects.toThrow(/access denied/i);
  });
});

it("pages open reports so resolved reports cannot hide the queue", async () => {
  await asUser(
    db,
    admin,
    async () => {
      expect((await db.query("select * from admin_chat_report_queue(0)")).rows).toHaveLength(100);
      expect((await db.query("select * from admin_chat_report_queue(100)")).rows).toHaveLength(2);
    },
    async () => {
      await db.query(
        "insert into booking_chat_report_evidence(message_id,reporter_id,thread_id,job_id,kind,body,message_created_at,reported_at,reason,status) select n,$1,gen_random_uuid(),'queued','text','test',now(),now(),'test','open' from generate_series(10000,10100) n",
        [customer.id],
      );
      await db.query(
        "insert into booking_chat_report_evidence(message_id,reporter_id,thread_id,job_id,kind,body,message_created_at,reported_at,reason,status) select n,$1,gen_random_uuid(),'resolved','text','test',now(),now(),'test','resolved' from generate_series(10200,10399) n",
        [customer.id],
      );
    },
  );
});

it("resolves and audits a retained report even after its source job is removed", async () => {
  await asUser(
    db,
    admin,
    async () => {
      const context = (
        await db.query<{ body: string }>("select * from admin_chat_report_context($1,$2)", [
          reported,
          customer.id,
        ])
      ).rows;
      expect(context).toHaveLength(11);
      expect(context).toContainEqual(expect.objectContaining({ body: "message 8" }));
      expect(
        (
          await db.query<{ ok: boolean }>(
            "select admin_resolve_chat_report($1,$2,'resolved','Reviewed') ok",
            [reported, customer.id],
          )
        ).rows[0].ok,
      ).toBe(true);
      expect(
        (
          await db.query<{ ok: boolean }>(
            "select admin_resolve_chat_report($1,$2,'resolved','Reviewed') ok",
            [reported, customer.id],
          )
        ).rows[0].ok,
      ).toBe(false);
      await db.exec("reset role");
      expect(
        (
          await db.query(
            "select status,resolution from booking_chat_report_evidence where message_id=$1",
            [reported],
          )
        ).rows[0],
      ).toEqual({ status: "resolved", resolution: "Reviewed" });
      expect(
        (
          await db.query<{ action: string }>(
            "select action from booking_chat_report_audit where message_id=$1 order by id",
            [reported],
          )
        ).rows.map((row) => row.action),
      ).toEqual(["created", "source_removed", "updated"]);
    },
    async () => {
      await db.query("delete from marketplace_jobs where id='moderation-reported'");
    },
  );
});

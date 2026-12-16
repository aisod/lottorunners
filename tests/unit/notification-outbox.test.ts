import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const customer = {
  id: "00000000-0000-4000-8000-0000000000e1",
  email: "outbox-customer@example.test",
};
const runner = { id: "00000000-0000-4000-8000-0000000000e2", email: "outbox-runner@example.test" };
const replacement = {
  id: "00000000-0000-4000-8000-0000000000e3",
  email: "outbox-replacement@example.test",
};
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, customer, { roles: "customer" });
  await createAuthUser(db, runner, { roles: "runner" });
  await createAuthUser(db, replacement, { roles: "runner" });
});
afterAll(async () => db?.close());

it("records a failed delivery and retries without duplicating the inbox", async () => {
  await db.exec("begin");
  try {
    await db.exec(
      "alter table notifications add constraint outbox_fixture_reject check(false) not valid",
    );
    await db.query("insert into marketplace_jobs(id,payload) values('outbox-job',$1)", [
      { customerEmail: customer.email, status: "accepted" },
    ]);
    const event = (
      await db.query<{ id: string; state: string; retry_count: number }>(
        "select id,state,retry_count from notification_events where job_id='outbox-job'",
      )
    ).rows[0];
    expect(event).toMatchObject({ state: "retry", retry_count: 1 });
    await db.exec("alter table notifications drop constraint outbox_fixture_reject");
    expect(
      (await db.query<{ count: number }>("select retry_notification_events(10) count")).rows[0]
        .count,
    ).toBe(0);
    await db.query(
      "update notification_events set next_attempt_at=now()-interval '1 second' where id=$1",
      [event.id],
    );
    expect(
      (await db.query<{ count: number }>("select retry_notification_events(10) count")).rows[0]
        .count,
    ).toBe(1);
    await db.query("select deliver_notification_event($1)", [event.id]);
    expect(
      (await db.query("select id from notifications where event_id=$1", [event.id])).rows,
    ).toHaveLength(1);
    expect(
      (await db.query("select state from notification_events where id=$1", [event.id])).rows[0],
    ).toEqual({ state: "delivered" });
  } finally {
    await db.exec("rollback");
  }
});

it("does not expose the event queue to ordinary users", async () => {
  await asUser(db, customer, async () => {
    await expect(db.query("select * from notification_events")).rejects.toThrow(
      /permission denied/i,
    );
  });
});

it("records a message event for the other booking participant", async () => {
  await asUser(
    db,
    runner,
    async () => {
      const thread = (await db.query<{ id: string }>("select open_booking_chat('outbox-chat') id"))
        .rows[0].id;
      await db.query("select send_booking_chat($1,gen_random_uuid(),'text','hello')", [thread]);
      await db.exec("reset role");
      expect(
        (
          await db.query(
            "select recipient_id,state from notification_events where job_id='outbox-chat' and title='New booking message'",
          )
        ).rows,
      ).toEqual([{ recipient_id: customer.id, state: "delivered" }]);
    },
    async () => {
      await db.query("insert into marketplace_jobs(id,payload) values('outbox-chat',$1)", [
        { customerEmail: customer.email, runnerId: runner.email, status: "accepted" },
      ]);
    },
  );
});

it("records a later return to the same job status as a new event", async () => {
  await db.exec("begin");
  try {
    await db.query("insert into marketplace_jobs(id,payload) values('repeat-status',$1)", [
      { customerEmail: customer.email, status: "pending" },
    ]);
    for (const status of ["accepted", "pending", "accepted"]) {
      await db.query(
        "update marketplace_jobs set payload=payload || $1::jsonb where id='repeat-status'",
        [{ status }],
      );
    }
    expect(
      (
        await db.query(
          "select id from notification_events where job_id='repeat-status' and title='Runner accepted your job'",
        )
      ).rows,
    ).toHaveLength(2);
  } finally {
    await db.exec("rollback");
  }
});

it("deduplicates scheduled reminders for a booking", async () => {
  await db.exec("begin");
  try {
    await db.query("insert into marketplace_jobs(id,payload) values('reminder-job',$1)", [
      {
        customerEmail: customer.email,
        status: "pending",
        scheduledAt: Date.now() + 10 * 60 * 1000,
      },
    ]);
    await db.query("select queue_scheduled_job_reminders(now())");
    await db.query("select queue_scheduled_job_reminders(now())");
    expect(
      (
        await db.query(
          "select id from notification_events where job_id='reminder-job' and title='Upcoming booking'",
        )
      ).rows,
    ).toHaveLength(1);
  } finally {
    await db.exec("rollback");
  }
});

it("does not deliver a queued reminder after its booking is cancelled", async () => {
  await db.exec("begin");
  try {
    await db.exec(
      "alter table notifications add constraint stale_reminder_reject check(false) not valid",
    );
    await db.query("insert into marketplace_jobs(id,payload) values('stale-reminder',$1)", [
      {
        customerEmail: customer.email,
        status: "pending",
        scheduledAt: Date.now() + 10 * 60 * 1000,
      },
    ]);
    await db.query("select queue_scheduled_job_reminders(now())");
    const event = (
      await db.query<{ id: string }>(
        "select id from notification_events where job_id='stale-reminder' and title='Upcoming booking'",
      )
    ).rows[0].id;
    await db.query(
      "update marketplace_jobs set payload=payload || $1::jsonb where id='stale-reminder'",
      [{ status: "cancelled" }],
    );
    await db.exec("alter table notifications drop constraint stale_reminder_reject");
    expect(
      (
        await db.query<{ delivered: boolean }>("select deliver_notification_event($1) delivered", [
          event,
        ])
      ).rows[0].delivered,
    ).toBe(false);
    expect(
      (await db.query("select state from notification_events where id=$1", [event])).rows[0],
    ).toEqual({ state: "cancelled" });
  } finally {
    await db.exec("rollback");
  }
});

it("notifies both the previous and replacement runner if cancellation changes the assignment", async () => {
  await db.exec("begin");
  try {
    await db.query("insert into marketplace_jobs(id,payload) values('changed-runner',$1)", [
      { customerEmail: customer.email, runnerId: runner.email, status: "accepted" },
    ]);
    await db.query(
      "update marketplace_jobs set payload=payload || $1::jsonb where id='changed-runner'",
      [{ status: "cancelled", runnerId: replacement.email }],
    );
    const rows = (
      await db.query<{ recipient_id: string }>(
        "select recipient_id from notification_events where job_id='changed-runner' and title='Job cancelled'",
      )
    ).rows;
    expect(rows.map((row) => row.recipient_id).sort()).toEqual(
      [customer.id, runner.id, replacement.id].sort(),
    );
  } finally {
    await db.exec("rollback");
  }
});

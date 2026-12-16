import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const customer = { id: "00000000-0000-4000-8000-000000000173", email: "events@example.test" };
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, customer, { roles: "customer" });
});
afterAll(async () => db?.close());

it("deduplicates the creation event and retries delivery only when due", async () => {
  await asUser(db, customer, async () => {
    await db.exec("reset role");
    await db.exec(`
      alter table notifications add constraint fixture_reject_delivery check(false) not valid;
    `);
    await db.query("insert into marketplace_jobs(id,payload) values('new-event',$1)", [
      { customerId: customer.email, status: "pending" },
    ]);
    const event = await db.query<{ id: string; event_key: string }>(`
      select id, event_key from notification_events
      where title='Booking request submitted'
    `);
    const { id, event_key: key } = event.rows[0];
    expect(JSON.parse(key)).toEqual(["job", "new-event", "created", customer.id]);
    await db.query("select deliver_notification_event($1)", [id]);
    expect(
      (await db.query("select state,retry_count from notification_events where id=$1", [id])).rows,
    ).toEqual([{ state: "retry", retry_count: 1 }]);
    await db.exec(`
      alter table notifications drop constraint fixture_reject_delivery;
      update marketplace_jobs set payload=payload || '{"status":"accepted"}' where id='new-event';
      update marketplace_jobs set payload=payload || '{"status":"pending"}' where id='new-event';
    `);
    await db.query("update notification_events set next_attempt_at=now() where id=$1", [id]);
    await db.query("select retry_notification_events()");
    await db.query("select deliver_notification_event($1)", [id]);
    expect(
      (await db.query("select state,retry_count from notification_events where id=$1", [id])).rows,
    ).toEqual([{ state: "delivered", retry_count: 1 }]);
    expect(
      (await db.query("select id from notifications where title='Booking request submitted'")).rows,
    ).toHaveLength(1);
  });
});

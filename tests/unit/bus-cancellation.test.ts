import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const buyer = { id: "00000000-0000-4000-8000-0000000000c1", email: "bus-buyer@example.test" };
const other = { id: "00000000-0000-4000-8000-0000000000c2", email: "bus-other@example.test" };
const admin = { id: "00000000-0000-4000-8000-0000000000c3", email: "bus-admin@example.test" };
let db: TestDatabase;
let orderId: string;
beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, buyer, { roles: "customer" });
  await createAuthUser(db, other, { roles: "customer" });
  await createAuthUser(db, admin, { roles: "customer" });
  await db.query("update profiles set roles=array['admin'] where id=$1", [admin.id]);
  const departure = (
    await db.query<{ id: string }>(
      "insert into bus_departures(origin,destination,departure_at,fare_nad,seat_count,published) values ('A','B',now()+interval '1 day',75,1,true) returning id",
    )
  ).rows[0].id;
  orderId = (
    await db.query<{ id: string }>("select * from start_product_order($1,$2,'bus',$3)", [
      buyer.id,
      randomUUID(),
      departure,
    ])
  ).rows[0].id;
  await db.query("update product_orders set provider='mock',provider_token=id::text where id=$1", [
    orderId,
  ]);
  await db.query("select settle_product_order($1::uuid,'mock',$1::uuid::text,75)", [orderId]);
});

it("requires an admin to attest that the refund was confirmed", async () => {
  await asUser(
    db,
    admin,
    async () => {
      await db.exec("savepoint no_confirmation");
      await expect(
        db.query("select admin_record_confirmed_product_refund($1,false)", [orderId]),
      ).rejects.toThrow(/access denied/i);
      await db.exec("rollback to savepoint no_confirmation");
      expect(
        (
          await db.query<{ ok: boolean }>(
            "select admin_record_confirmed_product_refund($1,true) ok",
            [orderId],
          )
        ).rows[0].ok,
      ).toBe(true);
      await db.exec("reset role");
      expect(
        (
          await db.query("select status from product_refund_obligations where order_id=$1", [
            orderId,
          ])
        ).rows[0],
      ).toEqual({ status: "recorded" });
      expect(
        (await db.query("select status from product_orders where id=$1", [orderId])).rows[0],
      ).toEqual({ status: "refunded" });
    },
    async () => {
      await db.query("update product_orders set status='refund_review' where id=$1", [orderId]);
      await db.query("insert into product_refund_obligations(order_id,amount_nad) values($1,75)", [
        orderId,
      ]);
    },
  );
});
afterAll(async () => db?.close());

it("creates exactly one refund obligation when the owner cancels twice", async () => {
  await asUser(db, buyer, async () => {
    await db.query("select cancel_bus_order($1)", [orderId]);
    await db.query("select cancel_bus_order($1)", [orderId]);
    await db.exec("reset role");
    expect(
      (await db.query("select order_id,amount_nad,status from product_refund_obligations")).rows,
    ).toEqual([{ order_id: orderId, amount_nad: "75.00", status: "pending" }]);
    expect(
      (await db.query("select status from product_orders where id=$1", [orderId])).rows[0],
    ).toEqual({ status: "refund_review" });
  });
});

it("does not allow another customer to cancel the order", async () => {
  await asUser(db, other, async () => {
    await expect(db.query("select cancel_bus_order($1)", [orderId])).rejects.toThrow(
      /unavailable/i,
    );
  });
});

it("requires review for an older order without a checkout policy snapshot", async () => {
  await asUser(
    db,
    buyer,
    async () => {
      await expect(db.query("select cancel_bus_order($1)", [orderId])).rejects.toThrow(
        /requires review/i,
      );
    },
    async () => {
      await db.query(
        "update product_orders set terms=terms - 'cancellation_cutoff_minutes' where id=$1",
        [orderId],
      );
    },
  );
});

it("refuses cancellation once the checkout cutoff has passed", async () => {
  await asUser(
    db,
    buyer,
    async () => {
      await expect(db.query("select cancel_bus_order($1)", [orderId])).rejects.toThrow(
        /deadline passed/i,
      );
    },
    async () => {
      await db.query(
        "update product_orders set terms=jsonb_set(terms,'{cancellation_cutoff_minutes}','1440'::jsonb) where id=$1",
        [orderId],
      );
    },
  );
});

it("does not record a refund without an obligation", async () => {
  await asUser(
    db,
    admin,
    async () => {
      await expect(
        db.query("select admin_record_confirmed_product_refund($1,true)", [orderId]),
      ).rejects.toThrow(/refund unavailable/i);
    },
    async () => {
      await db.query("update product_orders set status='refund_review' where id=$1", [orderId]);
    },
  );
});

it("prevents the service refund path from bypassing the bus obligation", async () => {
  await asUser(
    db,
    buyer,
    async () => {
      await db.exec("reset role");
      await expect(db.query("select record_product_refund($1)", [orderId])).rejects.toThrow(
        /obligation/i,
      );
    },
    async () => {
      await db.query("update product_orders set status='refund_review' where id=$1", [orderId]);
    },
  );
});

it("does not let the direct service refund path skip administrator confirmation", async () => {
  await asUser(
    db,
    buyer,
    async () => {
      await db.exec("reset role");
      await expect(db.query("select record_product_refund($1)", [orderId])).rejects.toThrow(
        /confirmation/i,
      );
    },
    async () => {
      await db.query("update product_orders set status='refund_review' where id=$1", [orderId]);
      await db.query("insert into product_refund_obligations(order_id,amount_nad) values($1,75)", [
        orderId,
      ]);
    },
  );
});

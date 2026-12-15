import { afterAll, beforeAll, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createMockPaymentProvider } from "../../src/lib/payments/mock-provider";
import { verifyProductCheckout } from "../../src/lib/payments/product-checkout";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const buyer = { id: "00000000-0000-4000-8000-000000000061", email: "travel-owner@example.test" };
const other = { id: "00000000-0000-4000-8000-000000000062", email: "travel-other@example.test" };
let db: TestDatabase;

beforeAll(async () => {
  db = await createMigratedDatabase();
  for (const user of [buyer, other]) await createAuthUser(db, user, { roles: "customer" });
});
afterAll(async () => db?.close());

async function order(user: string, kind: string, item: string, request = randomUUID()) {
  return (
    await db.query<{ id: string; amount_nad: string }>(
      "select * from start_product_order($1,$2,$3,$4)",
      [user, request, kind, item],
    )
  ).rows[0];
}

async function settle(id: string, amount: number) {
  await db.query("update product_orders set provider='mock',provider_token=id::text where id=$1", [
    id,
  ]);
  return (
    await db.query<{ status: string }>(
      "select settle_product_order($1::uuid,'mock',$1::uuid::text,$2) status",
      [id, amount],
    )
  ).rows[0].status;
}

it("allocates the last seat once, releases an expired hold and queues an unfulfillable late payment", async () => {
  const departure = (
    await db.query<{ id: string }>(
      "insert into bus_departures(origin,destination,departure_at,fare_nad,seat_count,published) values ('A','B',now()+interval '1 day',75,1,true) returning id",
    )
  ).rows[0];
  const contenders = await Promise.allSettled([
    order(buyer.id, "bus", departure.id),
    order(other.id, "bus", departure.id),
  ]);
  expect(contenders[0].status).toBe("fulfilled");
  expect(contenders[1].status).toBe("rejected");
  if (contenders[0].status !== "fulfilled") throw contenders[0].reason;
  const first = contenders[0].value;
  await db.query("update product_orders set hold_until=now()-interval '1 minute' where id=$1", [
    first.id,
  ]);
  const second = await order(other.id, "bus", departure.id);
  expect(await settle(first.id, 75)).toBe("refund_review");
  expect(await settle(second.id, 75)).toBe("confirmed");
  expect(await settle(second.id, 75)).toBe("confirmed");
  await asUser(db, buyer, async () => {
    expect((await db.query("select id from my_product_orders()")).rows).toEqual([{ id: first.id }]);
    await expect(
      db.query("select settle_product_order($1::uuid,'mock',$1::uuid::text,75)", [second.id]),
    ).rejects.toThrow(/permission denied/);
  });
});

it("grants coverage from mock settlement once, redeems once, then records a refund adjustment", async () => {
  await db.exec(
    "insert into subscription_packages(id,name,price_nad,max_members,term_days,covered_service,covered_bookings) values ('mock-term','Term',99,2,30,'ride',3)",
  );
  const request = randomUUID();
  const pending = await order(buyer.id, "package", "mock-term", request);
  expect(await order(buyer.id, "package", "mock-term", request)).toEqual(pending);
  const provider = createMockPaymentProvider({ environment: "test" });
  const checkout = await provider.createPayment({
    ref: pending.id,
    amountNad: 99,
    returnUrl: "http://localhost/payments/return",
    customer: { firstName: "Test", lastName: "User", email: buyer.email },
  });
  await db.query("update product_orders set provider=$1, provider_token=$2 where id=$3", [
    provider.name,
    checkout.providerToken,
    pending.id,
  ]);
  const stored = {
    id: pending.id,
    amount_nad: 99,
    status: "pending",
    provider: provider.name,
    provider_token: checkout.providerToken,
    verified_at: null,
  };
  const verify = () =>
    verifyProductCheckout(
      stored,
      provider,
      async (id, name, token, amount) =>
        (
          await db.query<{ status: string }>("select settle_product_order($1,$2,$3,$4) status", [
            id,
            name,
            token,
            amount,
          ])
        ).rows[0].status,
    );
  expect(await verify()).toBe("pending");
  expect((await db.query("select * from package_ledger")).rows).toHaveLength(0);
  provider.markPaid(checkout.providerToken);
  expect(await verify()).toBe("confirmed");
  expect(await verify()).toBe("confirmed");
  await db.query("insert into marketplace_jobs(id,payload) values ('covered-test',$1)", [
    { customerId: buyer.email, status: "pending", serviceType: "ride", estimatedFare: 42 },
  ]);
  await asUser(db, other, async () => {
    expect((await db.query("select * from my_package_entitlements()")).rows).toEqual([]);
    await expect(
      db.query("select use_package_booking($1,'covered-test')", [pending.id]),
    ).rejects.toThrow(/unavailable/i);
  });
  await db.exec("set role authenticated");
  try {
    await db.query("select set_config('request.jwt.claims',$1,false)", [
      JSON.stringify({ sub: buyer.id, email: buyer.email }),
    ]);
    await db.query("select add_package_member($1,$2)", [pending.id, other.email]);
    await db.query("select use_package_booking($1,'covered-test')", [pending.id]);
    await db.query("select use_package_booking($1,'covered-test')", [pending.id]);
    expect((await db.query("select units from my_package_entitlements()")).rows).toEqual([
      { units: 2 },
    ]);
  } finally {
    await db.exec("reset role");
    await db.exec("reset request.jwt.claims");
  }
  await db.query("select record_product_refund($1)", [pending.id]);
  await db.query("select record_product_refund($1)", [pending.id]);
  expect(
    (
      await db.query("select kind,units from package_ledger where entitlement_id=$1 order by id", [
        pending.id,
      ])
    ).rows,
  ).toEqual([
    { kind: "grant", units: 3 },
    { kind: "use", units: -1 },
    { kind: "refund", units: -2 },
  ]);
});

it("creates prepaid Windhoek occurrences once and preserves generated jobs when paused", async () => {
  const route = (
    await db.query<{ id: string }>(
      "insert into contract_routes(origin,destination,pickup_lat,pickup_lng,dropoff_lat,dropoff_lng,term_days,fare_nad,published) values ('A','B',-22,17,-23,18,30,100,true) returning id",
    )
  ).rows[0];
  const contract = (
    await db.query<{ id: string }>(
      "select * from start_product_order($1,$2,'contract',$3,1,array[1,2,3,4,5],time '07:00')",
      [buyer.id, randomUUID(), route.id],
    )
  ).rows[0];
  expect(await settle(contract.id, 100)).toBe("confirmed");
  const date = (
    await db.query<{ starts_on: string }>(
      "select starts_on::text from ride_contracts where id=$1",
      [contract.id],
    )
  ).rows[0].starts_on;
  const time = date + "T00:00:00Z";
  const generate = (from: string) =>
    db.query<{ count: number }>("select generate_contract_rides($1) count", [from]);
  expect((await generate(time)).rows[0].count).toBeGreaterThan(0);
  expect((await generate(time)).rows[0].count).toBe(0);
  const before = (
    await db.query(
      "select distinct extract(hour from scheduled_at at time zone 'UTC')::int as hour from contract_occurrences",
    )
  ).rows;
  expect(before).toEqual([{ hour: 5 }]);
  await asUser(db, buyer, async () => {
    await db.query("select set_ride_contract_status($1,'paused')", [contract.id]);
    await db.exec("reset role");
    expect(
      (await generate(new Date(Date.parse(time) + 86400000).toISOString())).rows[0].count,
    ).toBe(0);
    expect(
      (
        await db.query(
          "select id from marketplace_jobs where payload->>'paymentMethod'='prepaid_contract'",
        )
      ).rows.length,
    ).toBeGreaterThan(0);
  });
});

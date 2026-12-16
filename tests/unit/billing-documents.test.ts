import { afterAll, beforeAll, expect, it } from "vitest";
import { renderBillingPdf, type BillingSnapshot } from "../../src/lib/billing-pdf";
import {
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
} from "../helpers/pglite-supabase";

const business = { id: "00000000-0000-4000-8000-000000000081", email: "billing@example.test" };
const unrelated = { id: "00000000-0000-4000-8000-000000000082", email: "unrelated@example.test" };
let db: TestDatabase;
beforeAll(async () => {
  db = await createMigratedDatabase();
  await createAuthUser(db, business, { roles: "business" });
  await createAuthUser(db, unrelated, { roles: "business" });
  await db.query("insert into marketplace_jobs(id,payload) values ('invoice-test',$1)", [
    { businessEmail: business.email, customerEmail: business.email, status: "completed" },
  ]);
  await db.query(
    "insert into payments(job_id,customer_email,ref,payment_type,amount_nad,status,verified_at) values " +
      "('invoice-test',$1,'paid-document','full',45.25,'completed','2025-09-12T08:00:00Z')," +
      "('invoice-test',$1,'pending-document','first_half',10,'pending',null)",
    [business.email],
  );
});
afterAll(async () => db?.close());

const issue = async (user: string, kind: string, reference: string) => {
  return (
    await db.query<{ snapshot: BillingSnapshot | null }>(
      "select to_jsonb(issue_billing_document($1,$2,$3)) snapshot",
      [user, kind, reference],
    )
  ).rows[0].snapshot;
};

it("snapshots only verified owner documents and keeps the same billing data after source changes", async () => {
  expect(await issue(unrelated.id, "receipt", "paid-document")).toBeNull();
  expect(await issue(business.id, "receipt", "pending-document")).toBeNull();
  expect(await issue(unrelated.id, "invoice", "2025-09")).toBeNull();
  const receipt = await issue(business.id, "receipt", "paid-document");
  expect(receipt?.lines[0].amountCents).toBe(4525);
  expect(receipt).toMatchObject({
    issuer: "Lotto Runners (test documents)",
    issuer_address: "",
    issuer_contact: "",
    currency: "NAD",
    total_cents: 4525,
  });
  const invoice = await issue(business.id, "invoice", "2025-09");
  expect(invoice?.lines).toHaveLength(1);
  await db.query("update payments set status='refunded' where ref='paid-document'");
  expect(await issue(business.id, "invoice", "2025-09")).toEqual(invoice);
  expect(await issue(business.id, "receipt", "paid-document")).toEqual(receipt);
  await asUser(db, unrelated, async () => {
    expect((await db.query("select period from my_billing_periods()")).rows).toEqual([]);
    expect((await db.query("select id from billing_documents")).rows).toEqual([]);
    await expect(issue(business.id, "receipt", "paid-document")).rejects.toThrow(
      /permission denied/,
    );
  });
  await asUser(db, business, async () => {
    expect((await db.query("select period from my_billing_periods()")).rows).toEqual([
      { period: "2025-09" },
    ]);
  });
});

it("renders multiple pages with valid cross-reference byte offsets and escapes line labels", () => {
  const pdf = new TextDecoder().decode(
    renderBillingPdf({
      id: "synthetic-invoice",
      kind: "invoice",
      reference: "2025-09",
      issuer: "Lotto Runners",
      issuer_address: "42 Independence Avenue",
      issuer_contact: "help@example.test",
      issued_at: "2025-10-01T08:00:00Z",
      lines: Array.from({ length: 76 }, (_, n) => ({
        label: "Pickup (test) " + n,
        amountCents: 1000,
        date: "2025-09-12T08:00:00Z",
      })),
    }),
  );
  expect(pdf).toContain("/Type /Pages /Count 3");
  expect(pdf).toContain("Pickup \\(test\\) 75");
  expect(pdf).toContain("Lotto Runners statement");
  expect(pdf).toContain("42 Independence Avenue");
  expect(pdf).toContain("help@example.test");
  expect(pdf).toContain("Total N$ 760.00");
  const offset = Number(pdf.match(/startxref\n(\d+)/)?.[1]);
  expect(pdf.slice(offset, offset + 4)).toBe("xref");
  const entries = pdf.slice(offset).match(/^\d{10} 00000 n /gm) ?? [];
  expect(entries).toHaveLength(9);
  entries.forEach((entry, i) => {
    expect(pdf.slice(Number(entry.slice(0, 10)))).toMatch(new RegExp("^" + (i + 1) + " 0 obj"));
  });
});

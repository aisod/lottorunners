import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  asServiceRole,
  asUser,
  createAuthUser,
  createMigratedDatabase,
  type TestDatabase,
  type TestUser,
} from "../helpers/pglite-supabase";

const CUSTOMER: TestUser = {
  id: "00000000-0000-4000-8000-000000000011",
  email: "customer@test.local",
};
const OTHER_CUSTOMER: TestUser = {
  id: "00000000-0000-4000-8000-000000000012",
  email: "other-customer@test.local",
};
const STRANGER: TestUser = {
  id: "00000000-0000-4000-8000-000000000013",
  email: "stranger@test.local",
};
const RUNNER: TestUser = { id: "00000000-0000-4000-8000-000000000014", email: "runner@test.local" };
const OTHER_RUNNER: TestUser = {
  id: "00000000-0000-4000-8000-000000000015",
  email: "runner2@test.local",
};
const ADMIN: TestUser = { id: "00000000-0000-4000-8000-000000000016", email: "admin@test.local" };

function jobPayload(fields: Record<string, unknown>): string {
  return JSON.stringify({ serviceType: "errand", estimatedFare: 300, ...fields });
}

async function insertPayment(
  db: TestDatabase,
  row: {
    jobId: string;
    customer: string;
    ref: string;
    type: string;
    amount: number;
    status: string;
  },
) {
  await db.query(
    `insert into public.payments (job_id, customer_email, ref, payment_type, amount_nad, status)
     values ($1, $2, $3, $4, $5, $6)`,
    [row.jobId, row.customer, row.ref, row.type, row.amount, row.status],
  );
}

async function insertWithdrawalAsOwner(db: TestDatabase, runnerEmail: string, amount: number) {
  const result = await db.query<{ id: string }>(
    "insert into public.withdrawal_requests (runner_email, amount_nad) values ($1, $2) returning id",
    [runnerEmail, amount],
  );
  return result.rows[0].id;
}

async function balanceOf(db: TestDatabase, email?: string): Promise<number> {
  const result = await db.query<{ balance: string }>(
    "select public.runner_available_balance($1)::text as balance",
    [email ?? null],
  );
  return Number(result.rows[0].balance);
}

describe("payments and withdrawal_requests RLS (migrations on PGlite)", () => {
  let db: TestDatabase;

  it("prevents concurrent full and first-half checkouts from both settling", async () => {
    await expect(
      asServiceRole(db, () =>
        insertPayment(db, {
          jobId: "job-active",
          customer: CUSTOMER.email,
          ref: "conflict",
          type: "full",
          amount: 300,
          status: "completed",
        }),
      ),
    ).rejects.toThrow(/payments_one_initial_settlement/);
  });

  beforeAll(async () => {
    db = await createMigratedDatabase();

    for (const user of [CUSTOMER, OTHER_CUSTOMER, STRANGER, ADMIN]) {
      await createAuthUser(db, user, { roles: "customer" });
    }
    for (const user of [RUNNER, OTHER_RUNNER]) {
      await createAuthUser(db, user, { roles: "customer,runner", primary_role: "runner" });
    }
    await db.query(
      "update public.profiles set roles = array['admin','customer'], primary_role = 'admin' where id = $1",
      [ADMIN.id],
    );

    // job-done: completed, assigned to RUNNER, paid N$300 in full.
    // job-active: in progress, first half paid; must not count toward the runner balance yet.
    // job-other: belongs to OTHER_CUSTOMER and OTHER_RUNNER.
    await db.query(
      "insert into public.marketplace_jobs (id, payload) values ($1, $2), ($3, $4), ($5, $6)",
      [
        "job-done",
        jobPayload({
          customerEmail: CUSTOMER.email,
          runnerEmail: RUNNER.email,
          status: "completed",
        }),
        "job-active",
        jobPayload({
          customerEmail: CUSTOMER.email,
          runnerEmail: RUNNER.email,
          status: "in_progress",
        }),
        "job-other",
        jobPayload({
          customerEmail: OTHER_CUSTOMER.email,
          runnerEmail: OTHER_RUNNER.email,
          status: "completed",
        }),
      ],
    );
    await insertPayment(db, {
      jobId: "job-done",
      customer: CUSTOMER.email,
      ref: "job-done_full_errand_1",
      type: "full",
      amount: 300,
      status: "completed",
    });
    await insertPayment(db, {
      jobId: "job-active",
      customer: CUSTOMER.email,
      ref: "job-active_first_half_errand_1",
      type: "first_half",
      amount: 150,
      status: "completed",
    });
    await insertPayment(db, {
      jobId: "job-other",
      customer: OTHER_CUSTOMER.email,
      ref: "job-other_full_errand_1",
      type: "full",
      amount: 90,
      status: "completed",
    });
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  it("the migration can be applied again without errors", async () => {
    const sql = readFileSync(
      join(process.cwd(), "supabase", "migrations", "20261205140000_payments_and_withdrawals.sql"),
      "utf8",
    );
    await db.exec("begin");
    try {
      await expect(db.exec(sql)).resolves.toBeDefined();
    } finally {
      await db.exec("rollback");
    }
  });

  describe("payments", () => {
    it("a customer sees only their own payments", async () => {
      const rows = await asUser(db, CUSTOMER, async () => {
        const result = await db.query<{ ref: string; customer_email: string }>(
          "select ref, customer_email from public.payments order by ref",
        );
        return result.rows;
      });
      expect(rows.map((row) => row.ref)).toEqual([
        "job-active_first_half_errand_1",
        "job-done_full_errand_1",
      ]);
      expect(rows.every((row) => row.customer_email === CUSTOMER.email)).toBe(true);
    });

    it("a stranger sees no payments", async () => {
      const count = await asUser(db, STRANGER, async () => {
        const result = await db.query<{ n: number }>(
          "select count(*)::int as n from public.payments",
        );
        return result.rows[0].n;
      });
      expect(count).toBe(0);
    });

    it("an admin sees every payment", async () => {
      const count = await asUser(db, ADMIN, async () => {
        const result = await db.query<{ n: number }>(
          "select count(*)::int as n from public.payments",
        );
        return result.rows[0].n;
      });
      expect(count).toBe(3);
    });

    it("a signed-in user cannot insert a payment, even for their own job", async () => {
      await expect(
        asUser(db, CUSTOMER, () =>
          insertPayment(db, {
            jobId: "job-active",
            customer: CUSTOMER.email,
            ref: "forged",
            type: "second_half",
            amount: 150,
            status: "completed",
          }),
        ),
      ).rejects.toThrow(/permission denied/);
    });

    it("a signed-in user cannot mark their own payment completed or delete it", async () => {
      await expect(
        asUser(db, CUSTOMER, () =>
          db.query("update public.payments set status = 'refunded' where ref = $1", [
            "job-done_full_errand_1",
          ]),
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(
        asUser(db, CUSTOMER, () =>
          db.query("delete from public.payments where ref = $1", ["job-done_full_errand_1"]),
        ),
      ).rejects.toThrow(/permission denied/);
    });

    it("the service role can write payments", async () => {
      const status = await asServiceRole(db, async () => {
        await insertPayment(db, {
          jobId: "job-active",
          customer: CUSTOMER.email,
          ref: "job-active_second_half_errand_2",
          type: "second_half",
          amount: 150,
          status: "pending",
        });
        const result = await db.query<{ status: string }>(
          "update public.payments set status = 'completed' where ref = $1 returning status",
          ["job-active_second_half_errand_2"],
        );
        return result.rows[0].status;
      });
      expect(status).toBe("completed");
    });

    it("allows only one completed payment per job and payment type", async () => {
      await expect(
        asServiceRole(db, () =>
          insertPayment(db, {
            jobId: "job-done",
            customer: CUSTOMER.email,
            ref: "job-done_full_errand_2",
            type: "full",
            amount: 300,
            status: "completed",
          }),
        ),
      ).rejects.toThrow(/payments_one_settled_per_job_type|duplicate key/);
    });

    it("allows several pending attempts for the same job and payment type", async () => {
      const count = await asServiceRole(db, async () => {
        for (const ref of ["retry-1", "retry-2"]) {
          await insertPayment(db, {
            jobId: "job-done",
            customer: CUSTOMER.email,
            ref,
            type: "full",
            amount: 300,
            status: "pending",
          });
        }
        const result = await db.query<{ n: number }>(
          "select count(*)::int as n from public.payments where job_id = 'job-done' and payment_type = 'full'",
        );
        return result.rows[0].n;
      });
      expect(count).toBe(3);
    });

    it("rejects a zero amount and an unknown payment type", async () => {
      await expect(
        asServiceRole(db, () =>
          insertPayment(db, {
            jobId: "job-done",
            customer: CUSTOMER.email,
            ref: "zero",
            type: "full",
            amount: 0,
            status: "pending",
          }),
        ),
      ).rejects.toThrow(/check constraint/);
      await expect(
        asServiceRole(db, () =>
          insertPayment(db, {
            jobId: "job-done",
            customer: CUSTOMER.email,
            ref: "tip",
            type: "tip",
            amount: 10,
            status: "pending",
          }),
        ),
      ).rejects.toThrow(/check constraint/);
    });
  });

  describe("runner balance", () => {
    it("is 66.67% of completed payments on completed jobs: N$300 gives N$200.01", async () => {
      // round(300 * 0.6667, 2) = 200.01. The in-progress job's first half is not counted yet.
      const balance = await asUser(db, RUNNER, () => balanceOf(db));
      expect(balance).toBe(200.01);
    });

    it("counts both halves once the job is completed", async () => {
      const balance = await asUser(
        db,
        RUNNER,
        () => balanceOf(db),
        async () => {
          await db.query(
            "update public.marketplace_jobs set payload = jsonb_set(payload, '{status}', '\"completed\"') where id = 'job-active'",
          );
          await insertPayment(db, {
            jobId: "job-active",
            customer: CUSTOMER.email,
            ref: "job-active_second_half_errand_3",
            type: "second_half",
            amount: 150,
            status: "completed",
          });
        },
      );
      // round((300 + 150 + 150) * 0.6667, 2) = 400.02
      expect(balance).toBe(400.02);
    });

    it("an admin can read any runner's balance", async () => {
      const balance = await asUser(db, ADMIN, () => balanceOf(db, OTHER_RUNNER.email));
      expect(balance).toBe(60); // round(90 * 0.6667, 2) = 60.00
    });

    it("a runner cannot read another runner's balance", async () => {
      await expect(asUser(db, RUNNER, () => balanceOf(db, OTHER_RUNNER.email))).rejects.toThrow(
        /Not allowed/,
      );
    });

    it("clients cannot call the unchecked balance function", async () => {
      await expect(
        asUser(db, RUNNER, () =>
          db.query("select public.runner_balance_unchecked($1)", [OTHER_RUNNER.email]),
        ),
      ).rejects.toThrow(/permission denied/);
    });
  });

  describe("withdrawal_requests", () => {
    it("a runner can request a withdrawal for themselves, which reserves the money", async () => {
      const result = await asUser(db, RUNNER, async () => {
        const inserted = await db.query<{ status: string; runner_email: string }>(
          "insert into public.withdrawal_requests (runner_email, amount_nad) values ($1, 100) returning status, runner_email",
          [RUNNER.email],
        );
        return { row: inserted.rows[0], balance: await balanceOf(db) };
      });
      expect(result.row).toEqual({ status: "requested", runner_email: RUNNER.email });
      expect(result.balance).toBe(100.01);
    });

    it("a runner cannot request a withdrawal for another runner", async () => {
      await expect(
        asUser(db, RUNNER, () =>
          db.query(
            "insert into public.withdrawal_requests (runner_email, amount_nad) values ($1, 10)",
            [OTHER_RUNNER.email],
          ),
        ),
      ).rejects.toThrow(/row-level security/);
    });

    it("a runner cannot create a request that is already approved or paid", async () => {
      for (const status of ["approved", "paid"]) {
        await expect(
          asUser(db, RUNNER, () =>
            db.query(
              "insert into public.withdrawal_requests (runner_email, amount_nad, status, eft_reference) values ($1, 10, $2, 'EFT1')",
              [RUNNER.email, status],
            ),
          ),
        ).rejects.toThrow(/permission denied/);
      }
    });

    it("a runner cannot withdraw more than their available balance", async () => {
      await expect(
        asUser(db, RUNNER, () =>
          db.query(
            "insert into public.withdrawal_requests (runner_email, amount_nad) values ($1, 200.02)",
            [RUNNER.email],
          ),
        ),
      ).rejects.toThrow(/exceeds available balance/);
    });

    it("open requests count against the balance, so two requests cannot spend it twice", async () => {
      await expect(
        asUser(
          db,
          RUNNER,
          () =>
            db.query(
              "insert into public.withdrawal_requests (runner_email, amount_nad) values ($1, 150)",
              [RUNNER.email],
            ),
          async () => {
            await insertWithdrawalAsOwner(db, RUNNER.email, 150);
          },
        ),
      ).rejects.toThrow(/exceeds available balance/);
    });

    it("a customer with no earnings cannot request a withdrawal", async () => {
      await expect(
        asUser(db, STRANGER, () =>
          db.query(
            "insert into public.withdrawal_requests (runner_email, amount_nad) values ($1, 1)",
            [STRANGER.email],
          ),
        ),
      ).rejects.toThrow(/exceeds available balance/);
    });

    it("a runner cannot approve their own request", async () => {
      let id = "";
      const updated = await asUser(
        db,
        RUNNER,
        async () => {
          const result = await db.query(
            "update public.withdrawal_requests set status = 'approved' where id = $1 returning id",
            [id],
          );
          return result.rows.length;
        },
        async () => {
          id = await insertWithdrawalAsOwner(db, RUNNER.email, 50);
        },
      );
      expect(updated).toBe(0);
    });

    it("other users cannot see a runner's requests; the runner and an admin can", async () => {
      const setup = async () => {
        await insertWithdrawalAsOwner(db, RUNNER.email, 50);
      };
      const countFor = (user: TestUser) =>
        asUser(
          db,
          user,
          async () => {
            const result = await db.query<{ n: number }>(
              "select count(*)::int as n from public.withdrawal_requests",
            );
            return result.rows[0].n;
          },
          setup,
        );
      expect(await countFor(STRANGER)).toBe(0);
      expect(await countFor(OTHER_RUNNER)).toBe(0);
      expect(await countFor(RUNNER)).toBe(1);
      expect(await countFor(ADMIN)).toBe(1);
    });

    it("an admin can approve and then mark paid with an EFT reference", async () => {
      let id = "";
      const row = await asUser(
        db,
        ADMIN,
        async () => {
          await db.query(
            "update public.withdrawal_requests set status = 'approved', admin_note = 'ok' where id = $1",
            [id],
          );
          const result = await db.query<{
            status: string;
            decided_by: string;
            decided_at: string | null;
            eft_reference: string;
          }>(
            "update public.withdrawal_requests set status = 'paid', eft_reference = 'EFT-123' where id = $1 returning status, decided_by, decided_at, eft_reference",
            [id],
          );
          return result.rows[0];
        },
        async () => {
          id = await insertWithdrawalAsOwner(db, RUNNER.email, 50);
        },
      );
      expect(row.status).toBe("paid");
      expect(row.decided_by).toBe(ADMIN.email);
      expect(row.decided_at).not.toBeNull();
      expect(row.eft_reference).toBe("EFT-123");
    });

    it("an admin cannot mark a request paid without an EFT reference", async () => {
      let id = "";
      await expect(
        asUser(
          db,
          ADMIN,
          () =>
            db.query("update public.withdrawal_requests set status = 'paid' where id = $1", [id]),
          async () => {
            id = await insertWithdrawalAsOwner(db, RUNNER.email, 50);
          },
        ),
      ).rejects.toThrow(/withdrawal_paid_needs_eft_reference/);
    });

    it("an admin cannot reopen a decided request or change its amount", async () => {
      let id = "";
      const setup = async () => {
        id = await insertWithdrawalAsOwner(db, RUNNER.email, 50);
        await db.query("update public.withdrawal_requests set status = 'rejected' where id = $1", [
          id,
        ]);
      };
      await expect(
        asUser(
          db,
          ADMIN,
          () =>
            db.query("update public.withdrawal_requests set status = 'requested' where id = $1", [
              id,
            ]),
          setup,
        ),
      ).rejects.toThrow(/cannot move from rejected to requested/);
      await expect(
        asUser(
          db,
          ADMIN,
          () =>
            db.query("update public.withdrawal_requests set amount_nad = 1 where id = $1", [id]),
          setup,
        ),
      ).rejects.toThrow(/permission denied/);
    });

    it("a rejected request gives the money back to the balance", async () => {
      const balance = await asUser(
        db,
        RUNNER,
        () => balanceOf(db),
        async () => {
          const id = await insertWithdrawalAsOwner(db, RUNNER.email, 200);
          await db.query(
            "update public.withdrawal_requests set status = 'rejected' where id = $1",
            [id],
          );
        },
      );
      expect(balance).toBe(200.01);
    });
  });
});

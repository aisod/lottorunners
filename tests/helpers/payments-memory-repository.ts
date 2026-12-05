import type {
  NewPaymentRecord,
  PaymentJob,
  PaymentRecord,
  PaymentRepository,
} from "@/lib/payments/payment-service";
import type { PaymentStatus } from "@/lib/payments/types";

/** In-memory PaymentRepository that mirrors the constraints in the payments migration. */
export class MemoryPaymentRepository implements PaymentRepository {
  jobs = new Map<string, PaymentJob>();
  payments: PaymentRecord[] = [];
  rawLookups = new Map<string, unknown>();
  private nextId = 1;

  constructor(private readonly clock: () => Date = () => new Date()) {}

  addJob(job: PaymentJob): void {
    this.jobs.set(job.id, job);
  }

  addPayment(row: Partial<PaymentRecord> & NewPaymentRecord): PaymentRecord {
    const record: PaymentRecord = {
      id: `pay-${this.nextId++}`,
      status: "pending",
      providerToken: null,
      attempts: 0,
      verifiedAt: null,
      createdAt: this.clock(),
      ...row,
    };
    this.assertUnique(record);
    this.payments.push(record);
    return record;
  }

  private assertUnique(candidate: PaymentRecord): void {
    if (this.payments.some((p) => p.ref === candidate.ref && p.id !== candidate.id)) {
      throw new Error("duplicate key value violates unique constraint payments_ref_key");
    }
    const settled = (s: PaymentStatus) => s === "completed" || s === "processing";
    if (
      settled(candidate.status) &&
      this.payments.some(
        (p) =>
          p.id !== candidate.id &&
          p.jobId === candidate.jobId &&
          p.paymentType === candidate.paymentType &&
          settled(p.status),
      )
    ) {
      throw new Error("duplicate key value violates payments_one_settled_per_job_type");
    }
  }

  async getJob(jobId: string) {
    return this.jobs.get(jobId) ?? null;
  }

  async listPaymentsForJob(jobId: string) {
    return this.payments.filter((p) => p.jobId === jobId).map((p) => ({ ...p }));
  }

  async insertPayment(row: NewPaymentRecord) {
    return { ...this.addPayment(row) };
  }

  async setProviderToken(id: string, providerToken: string) {
    this.find(id).providerToken = providerToken;
  }

  async getPaymentByRef(ref: string) {
    const found = this.payments.find((p) => p.ref === ref);
    return found ? { ...found } : null;
  }

  async recordLookup(id: string, raw: unknown) {
    this.find(id).attempts += 1;
    this.rawLookups.set(id, raw);
  }

  async transitionStatus(
    id: string,
    from: PaymentStatus[],
    to: PaymentStatus,
    extra?: { verifiedAt?: Date },
  ) {
    const record = this.find(id);
    if (!from.includes(record.status)) return null;
    this.assertUnique({ ...record, status: to });
    record.status = to;
    if (extra?.verifiedAt) record.verifiedAt = extra.verifiedAt;
    return { ...record };
  }

  async listPendingCreatedBefore(cutoff: Date) {
    return this.payments
      .filter((p) => p.status === "pending" && p.createdAt.getTime() < cutoff.getTime())
      .map((p) => ({ ...p }));
  }

  private find(id: string): PaymentRecord {
    const record = this.payments.find((p) => p.id === id);
    if (!record) throw new Error(`No payment ${id}`);
    return record;
  }
}

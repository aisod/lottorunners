import type { Job } from "./data";

/** The numbered stops of a business batch, with their notes, in delivery order. */
export function dispatchStops(job: Job) {
  return (job.dropoffs ?? []).map((address, index) => ({
    number: index + 1,
    address,
    notes: job.stopNotes?.[index] ?? "",
  }));
}

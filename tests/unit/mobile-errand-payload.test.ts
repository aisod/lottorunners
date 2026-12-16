import { expect, it } from "vitest";
import { EMPTY_DETAILS, type Job } from "../../apps/mobile/src/data";
import { newPayload } from "../../apps/mobile/src/jobs";

it("does not send a stale shop preference with a non-shopping errand", () => {
  const job: Job = {
    id: "job-1",
    status: "pending",
    service: "errand",
    from: "Office",
    to: "Home",
    fareNad: 30,
    variant: "Elderly assistance",
    details: { ...EMPTY_DETAILS, task: "Collect documents", storePreference: "Old shop" },
  };
  const user = { name: "Demo", email: "demo@example.test", phone: "000" };
  expect(newPayload(job, user, "customer").description).toBe("Collect documents");
  expect(newPayload({ ...job, variant: "Personal Shopper" }, user, "customer").description).toBe(
    "Collect documents · Old shop",
  );
});

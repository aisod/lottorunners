import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => false,
  isLocalDevAuthAllowed: () => false,
  getDataSyncMode: () => "local-only" as const,
}));

import { completeJobWithRating, getJob } from "@/lib/jobs-service";
import type { MarketplaceJob, MarketplaceJobStatus } from "@/lib/jobs-types";

const JOBS_KEY = "lr-marketplace-jobs-v1";
const CUSTOMER_EMAIL = "customer@test.com";

function createJob(status: MarketplaceJobStatus): MarketplaceJob {
  return {
    id: "job-rate-test",
    customerId: CUSTOMER_EMAIL,
    customerEmail: CUSTOMER_EMAIL,
    customerName: "Test Customer",
    runnerId: "runner@test.com",
    runnerEmail: "runner@test.com",
    runnerName: "Test Runner",
    serviceType: "ride",
    pickupAddress: "Pickup",
    pickup: { lat: 0, lng: 0 },
    dropoffAddress: "Dropoff",
    dropoff: { lat: 1, lng: 1 },
    estimatedFare: 30,
    distanceKm: 2,
    etaMin: 5,
    paymentMethod: "cash",
    status,
    scheduleMode: "now",
    createdAt: 1000,
    completedAt: status === "completed" ? 2000 : undefined,
  };
}

function writeJob(job: MarketplaceJob): void {
  localStorage.setItem(JOBS_KEY, JSON.stringify([job]));
}

describe("customer runner rating", () => {
  beforeEach(() => {
    localStorage.removeItem(JOBS_KEY);
  });

  it("does not complete an active job when the customer submits a rating", () => {
    writeJob(createJob("in_progress"));

    expect(completeJobWithRating("job-rate-test", CUSTOMER_EMAIL, 5)).toBeNull();
    const job = getJob("job-rate-test");
    expect(job?.status).toBe("in_progress");
    expect(job?.completedAt).toBeUndefined();
    expect(job?.rating).toBeUndefined();
    expect(job).not.toHaveProperty("rating");
  });

  it("saves the rating for a job the runner already completed", () => {
    writeJob(createJob("completed"));

    const rated = completeJobWithRating("job-rate-test", CUSTOMER_EMAIL, 4);

    expect(rated).toMatchObject({
      status: "completed",
      completedAt: 2000,
      rating: 4,
    });
    expect(getJob("job-rate-test")).toMatchObject({ status: "completed", rating: 4 });
  });
});

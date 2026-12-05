import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => false,
  isLocalDevAuthAllowed: () => false,
  getDataSyncMode: () => "local-only" as const,
}));

vi.mock("@/lib/jobs-service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/jobs-service")>();
  return { ...actual, getCurrentCustomerId: () => CUSTOMER_EMAIL };
});

import { useCustomerApp } from "@/lib/customer-store";
import { getJob } from "@/lib/jobs-service";
import type { MarketplaceJob, MarketplaceJobStatus } from "@/lib/jobs-types";

const JOBS_KEY = "lr-marketplace-jobs-v1";
const CUSTOMER_EMAIL = "customer@test.com";
const JOB_ID = "job-complete-booking-test";

function writeJob(status: MarketplaceJobStatus): void {
  const job: MarketplaceJob = {
    id: JOB_ID,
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
  localStorage.setItem(JOBS_KEY, JSON.stringify([job]));
}

describe("customer completeBooking", () => {
  beforeEach(() => {
    localStorage.clear();
    useCustomerApp.getState().reset();
  });

  it("keeps tracking a job the runner has not completed yet", () => {
    writeJob("in_progress");
    useCustomerApp.getState().setActiveJobId(JOB_ID);

    useCustomerApp.getState().completeBooking(5);

    expect(useCustomerApp.getState().activeJobId).toBe(JOB_ID);
    expect(getJob(JOB_ID)?.status).toBe("in_progress");
    expect(getJob(JOB_ID)?.rating).toBeUndefined();
  });

  it("records the rating and clears the booking once the job is completed", () => {
    writeJob("completed");
    useCustomerApp.getState().setActiveJobId(JOB_ID);

    useCustomerApp.getState().completeBooking(4);

    expect(useCustomerApp.getState().activeJobId).toBeNull();
    expect(getJob(JOB_ID)).toMatchObject({ status: "completed", rating: 4 });
    expect(useCustomerApp.getState().history[0]).toMatchObject({ id: JOB_ID });
  });
});

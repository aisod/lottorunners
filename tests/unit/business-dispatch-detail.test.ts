import { expect, it, vi } from "vitest";
import type { Job } from "../../apps/mobile/src/data";

vi.mock("../../apps/mobile/src/store", () => ({ useStore: () => ({}) }));

it("opens only the signed-in business's own batch", async () => {
  const { findBusinessDispatch } = await import("../../apps/mobile/src/business");
  const batch = { id: "batch-1", batch: "Test batch", customer: "owner@example.test" } as Job;
  expect(findBusinessDispatch([batch], batch.id, "owner@example.test")).toBe(batch);
  expect(findBusinessDispatch([batch], batch.id, "other@example.test")).toBeUndefined();
  expect(
    findBusinessDispatch([{ ...batch, batch: undefined }], batch.id, batch.customer!),
  ).toBeUndefined();
});

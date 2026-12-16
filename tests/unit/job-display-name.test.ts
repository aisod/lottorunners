import { expect, it } from "vitest";
import { jobDisplayName } from "@/lib/ride-categories";

it("uses the customer ride type and business batch name for admin displays", () => {
  expect(jobDisplayName({ serviceType: "ride", subType: "women" }, "Ride")).toBe("Women Only");
  expect(jobDisplayName({ serviceType: "delivery", batchName: "Test batch" }, "Delivery")).toBe(
    "Test batch",
  );
  expect(jobDisplayName({ serviceType: "ride", subType: "legacy" }, "Ride")).toBe("legacy");
  expect(jobDisplayName({ serviceType: "delivery" }, "Delivery")).toBe("Delivery");
});

import type { ServiceType } from "./types";
import { createBusinessBatchKey } from "../../apps/mobile/src/business-batch";

export type BusinessBulkDraftStop = {
  address: string;
  notes: string;
  row?: number;
};

export type BusinessBulkDraft = {
  batchName: string;
  batchKey: string;
  pickupAddress: string;
  serviceType: ServiceType;
  stops: BusinessBulkDraftStop[];
  fromImport?: boolean;
};

const BUSINESS_BULK_DRAFT_KEY = "business-bulk-review-draft";

export function saveBusinessBulkDraft(
  draft: Omit<BusinessBulkDraft, "batchKey"> & { batchKey?: string },
) {
  if (typeof window === "undefined") {
    return;
  }

  window.sessionStorage.setItem(
    BUSINESS_BULK_DRAFT_KEY,
    JSON.stringify({ ...draft, batchKey: draft.batchKey ?? createBusinessBatchKey() }),
  );
}

export function loadBusinessBulkDraft(): BusinessBulkDraft | null {
  if (typeof window === "undefined") {
    return null;
  }

  const rawDraft = window.sessionStorage.getItem(BUSINESS_BULK_DRAFT_KEY);
  if (!rawDraft) {
    return null;
  }

  try {
    const parsedDraft = JSON.parse(rawDraft) as Partial<BusinessBulkDraft>;
    if (!Array.isArray(parsedDraft.stops)) {
      return null;
    }

    const serviceType =
      parsedDraft.serviceType === "errand" ||
      parsedDraft.serviceType === "delivery" ||
      parsedDraft.serviceType === "truck" ||
      parsedDraft.serviceType === "ride"
        ? parsedDraft.serviceType
        : "delivery";

    return {
      batchName:
        typeof parsedDraft.batchName === "string" ? parsedDraft.batchName : "Untitled batch",
      batchKey:
        typeof parsedDraft.batchKey === "string" ? parsedDraft.batchKey : createBusinessBatchKey(),
      pickupAddress: typeof parsedDraft.pickupAddress === "string" ? parsedDraft.pickupAddress : "",
      serviceType,
      stops: parsedDraft.stops.map((stop) => ({
        address: typeof stop?.address === "string" ? stop.address : "",
        notes: typeof stop?.notes === "string" ? stop.notes : "",
        row: Number.isInteger(stop?.row) ? stop.row : undefined,
      })),
      fromImport: parsedDraft.fromImport === true,
    };
  } catch {
    return null;
  }
}

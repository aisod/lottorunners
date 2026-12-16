import type { BusinessBulkDraft } from "./business-bulk-draft";
import { formatBatchRowErrors, parseBusinessStops } from "../../apps/mobile/src/business-batch";
import { getUserDisplayName, getUserPhone } from "./auth-users";
import { geocodeRouteStop, isValidRouteStop } from "./geocode-address";
import type { JobRouteStop } from "./job-route-stops";
import { getActiveStopIndex, getJobRouteStops, isMultiStopJob } from "./job-route-stops";
import {
  getCurrentBusinessId,
  insertBusinessJobs,
  listJobsForBusiness,
  type BusinessJobCreateResult,
} from "./jobs-service";
import { SERVICES } from "./services";
import type { MarketplaceJob } from "./jobs-types";
import type { LatLng, ServiceType } from "./types";

export { getCurrentBusinessId, listJobsForBusiness };

export type BusinessBulkSubmitResult =
  | { ok: true; jobs: MarketplaceJob[]; batchId: string }
  | { ok: false; error: string; partial?: MarketplaceJob[] };

export function businessJobActivityTitle(job: MarketplaceJob): string {
  const service = SERVICES[job.serviceType]?.label ?? "Delivery";
  if (job.batchName && isMultiStopJob(job)) {
    const total = getJobRouteStops(job).length;
    const current = getActiveStopIndex(job) + 1;
    if (job.status === "completed") {
      return `${service} · ${job.batchName} (${total} stops)`;
    }
    return `${service} · ${job.batchName} (stop ${current}/${total})`;
  }
  if (job.batchName && job.batchStopIndex != null) {
    return `${service} · ${job.batchName} (stop ${job.batchStopIndex + 1})`;
  }
  return `${service} · ${job.dropoffAddress}`;
}

export async function createJobsFromBusinessBulk(
  draft: BusinessBulkDraft,
  businessEmail: string,
): Promise<BusinessBulkSubmitResult> {
  const businessName = getUserDisplayName(businessEmail) ?? businessEmail.split("@")[0] ?? "Business";
  const businessPhone = getUserPhone(businessEmail) ?? undefined;
  const serviceType = draft.serviceType ?? "delivery";
  const pickupText = draft.pickupAddress?.trim() ?? "";

  if (!pickupText) {
    return { ok: false, error: "Enter a pickup / dispatch origin address for this batch." };
  }

  const { stops: validStops, errors } = parseBusinessStops(draft.stops);
  if (errors.length > 0) {
    return { ok: false, error: formatBatchRowErrors(errors) };
  }

  const pickupStop = await geocodeRouteStop(pickupText, null);
  if (!isValidRouteStop(pickupStop)) {
    return {
      ok: false,
      error: "Could not locate the pickup address. Pick a search result or refine the address.",
    };
  }

  const batchId = draft.batchKey;
  const batchName = draft.batchName.trim() || "Business batch";
  const batchStops: JobRouteStop[] = [];
  let totalFare = 0;
  let totalDistanceKm = 0;
  let totalEtaMin = 0;
  let originCoord = pickupStop!.coord;

  for (let i = 0; i < validStops.length; i++) {
    const stop = validStops[i];
    const destStop = await geocodeRouteStop(stop.address.trim(), originCoord);
    if (!isValidRouteStop(destStop) || !destStop) {
      return { ok: false, error: `Row ${stop.row}. Could not locate "${stop.address}".` };
    }

    const distanceKm = haversineKm(originCoord, destStop.coord);
    const base = SERVICES[serviceType].baseFare;
    const fare = Math.round(base + SERVICES[serviceType].perKm * Math.max(distanceKm, 0.5));
    totalFare += fare;
    totalDistanceKm += distanceKm;
    totalEtaMin += SERVICES[serviceType].etaMin + Math.round(distanceKm * 2);

    batchStops.push({
      address: destStop.label,
      coord: destStop.coord,
      notes: stop.notes.trim() || undefined,
    });
    originCoord = destStop.coord;
  }

  const firstStop = batchStops[0];
  const stopNotes = batchStops
    .map((s, i) => (s.notes ? `Stop ${i + 1}: ${s.notes}` : null))
    .filter(Boolean)
    .join(" · ");

  const job: MarketplaceJob = {
    id: batchId,
    source: "business",
    businessId: businessEmail,
    businessEmail,
    businessName,
    batchId,
    clientBatchKey: batchId,
    batchName,
    batchStops,
    currentStopIndex: 0,
    customerId: businessEmail,
    customerEmail: businessEmail,
    customerName: businessName,
    customerPhone: businessPhone,
    serviceType,
    pickupAddress: pickupStop!.label,
    pickup: pickupStop!.coord,
    dropoffAddress: firstStop.address,
    dropoff: firstStop.coord,
    description:
      stopNotes ||
      `Business dispatch · ${batchName}${batchStops.length > 1 ? ` · ${batchStops.length} stops` : ""}`,
    estimatedFare: totalFare,
    distanceKm: Math.round(totalDistanceKm * 10) / 10,
    etaMin: totalEtaMin,
    paymentMethod: "cash",
    status: "pending",
    scheduleMode: "now",
    createdAt: Date.now(),
  };

  const persist = await insertBusinessJobs([job]);
  if (!persist.ok) {
    return { ok: false, error: persist.error ?? "Failed to save jobs to the server.", partial: [job] };
  }

  return { ok: true, jobs: persist.jobs, batchId };
}

function haversineKm(a: LatLng, b: LatLng): number {
  const r = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return r * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

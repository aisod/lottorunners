import type { CargoPhotoUrls } from "./cargo-photos";
import type { ErrandCategoryId } from "./errand-categories";
import type { JobRouteStop } from "./job-route-stops";
import type { LatLng, PaymentMethod, ScheduleMode, ServiceType } from "./types";

/** Shared marketplace job lifecycle (customer ↔ runner). */
export type MarketplaceJobStatus =
  | "pending"
  | "declined"
  | "accepted"
  | "en_route"
  | "arrived"
  | "in_progress"
  | "completed"
  | "cancelled";

export interface MarketplaceJob {
  id: string;
  /** Customer account email (same as auth session email). */
  customerId: string;
  customerEmail: string;
  customerName: string;
  customerPhone?: string;
  /** Assigned runner account email. */
  runnerId?: string;
  runnerEmail?: string;
  runnerName?: string;
  runnerPhone?: string;
  serviceType: ServiceType;
  subType?: string;
  pickupAddress: string;
  pickup: LatLng;
  dropoffAddress: string;
  dropoff: LatLng;
  description?: string;
  estimatedFare: number;
  distanceKm: number;
  etaMin: number;
  paymentMethod: PaymentMethod;
  status: MarketplaceJobStatus;
  scheduleMode: ScheduleMode;
  scheduledAt?: number;
  extraHelpers?: number;
  basketValue?: number;
  durationMin?: number;
  createdAt: number;
  acceptedAt?: number;
  completedAt?: number;
  rating?: number;
  runnerRating?: number;
  proofPhotoUrl?: string;
  /** Customer-uploaded cargo photos (truck / moving). */
  cargoPhotoUrls?: CargoPhotoUrls;
  errandCategory?: ErrandCategoryId;
  /** Who created the job — customer app vs business portal. */
  source?: "customer" | "business";
  businessId?: string;
  businessEmail?: string;
  businessName?: string;
  batchId?: string;
  clientBatchKey?: string;
  batchName?: string;
  /** @deprecated Legacy one-job-per-stop batches; use batchStops on new dispatches. */
  batchStopIndex?: number;
  /** Ordered drop-offs for a single business batch job. */
  batchStops?: JobRouteStop[];
  /** Index into batchStops for the stop the runner is delivering to now. */
  currentStopIndex?: number;
  /** Last known server `marketplace_jobs.updated_at` (ms), for merge on hydrate. */
  serverUpdatedAt?: number;
}

export type BookingValidationResult =
  | { ok: true }
  | { ok: false; errors: Record<string, string> };

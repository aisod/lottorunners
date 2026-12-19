import {
  EMPTY_DETAILS,
  ERRANDS,
  RIDES,
  SERVICES,
  STATUS_LABEL,
  TRUCKS,
  isShoppingErrand,
  type Job,
  type User,
  type Role,
  type ServiceType,
  type MapPoint,
} from "./data";
const SUBTYPES = { ride: RIDES, truck: TRUCKS, errand: ERRANDS, delivery: [] };
type Payload = {
  id: string;
  status: Job["status"] | "declined";
  customerId: string;
  customerEmail: string;
  customerPhone?: string;
  runnerId?: string;
  runnerEmail?: string;
  runnerPhone?: string;
  runnerName?: string;
  vehiclePlate?: string;
  acceptedAt?: number;
  arrivedAt?: number;
  source?: "customer" | "business";
  businessId?: string;
  businessEmail?: string;
  batchName?: string;
  batchStops?: { address: string; coord: MapPoint; notes?: string; completedAt?: number }[];
  currentStopIndex?: number;
  serviceType: ServiceType;
  subType?: string;
  estimatedFare: number;
  pickupAddress: string;
  pickup: MapPoint;
  dropoffAddress: string;
  dropoff: MapPoint;
  description?: string;
  cargoPhotos?: string[];
  helpers?: number;
  basketValue?: number;
  durationMin?: number;
  distanceKm: number;
  etaMin: number;
  createdAt: number;
  scheduledAt?: number;
  completedAt?: number;
  rating?: number;
};
export type JobRow = { id: string; payload: Payload; updated_at: string };
export function jobOwnerFilter(role: Role, email: string) {
  if (role !== "customer" && role !== "business") return null;
  const fields =
    role === "customer"
      ? ["customerEmail", "customerId"]
      : ["businessEmail", "businessId", "customerEmail", "customerId"];
  // PostgREST treats * as a wildcard in ilike. Use equality for a literal * address.
  const exact = email.includes("*");
  const value = exact ? email : email.replace(/[\\%_]/g, "\\$&");
  const operand = '"' + value.replace(/["\\]/g, "\\$&") + '"';
  return fields
    .map((field) => "payload->>" + field + "." + (exact ? "eq" : "ilike") + "." + operand)
    .join(",");
}
export function fromPayload({ id, payload: p }: JobRow): Job | undefined {
  if (
    !p ||
    !Object.prototype.hasOwnProperty.call(SERVICES, p.serviceType) ||
    !Object.prototype.hasOwnProperty.call(STATUS_LABEL, p.status) ||
    p.status === "declined"
  )
    return undefined;
  return {
    id,
    status: p.status,
    service: p.serviceType,
    customer: (p.businessEmail || p.businessId || p.customerEmail || p.customerId)
      ?.trim()
      .toLowerCase(),
    runner: (p.runnerId?.trim() || p.runnerEmail?.trim())?.toLowerCase(),
    runnerPhone: p.runnerPhone,
    runnerName: p.runnerName,
    vehiclePlate: p.vehiclePlate,
    acceptedAt: p.acceptedAt,
    arrivedAt: p.arrivedAt,
    customerPhone: p.customerPhone,
    from: p.pickupAddress,
    to: p.dropoffAddress,
    stops: {
      pickup: { label: p.pickupAddress, point: p.pickup },
      destination: { label: p.dropoffAddress, point: p.dropoff },
    },
    fareNad: Number.isFinite(p.estimatedFare) ? p.estimatedFare : 0,
    createdAt: p.createdAt,
    completedAt: p.completedAt,
    scheduledAt: p.scheduledAt,
    rating: p.rating,
    etaMin: p.etaMin,
    distanceKm: p.distanceKm,
    batch: p.source === "business" ? p.batchName || "Business batch" : undefined,
    dropoffs: p.batchStops?.map((s) => s.address),
    stopIndex: p.currentStopIndex,
    stopNotes: p.batchStops?.map((s) => s.notes ?? ""),
    routeStops: p.batchStops?.map((s) => ({ label: s.address, point: s.coord })),
    variant: SUBTYPES[p.serviceType].find((r) => r.id === p.subType)?.label ?? p.subType,
    details: {
      ...EMPTY_DETAILS,
      cargoPhotos: Array.isArray(p.cargoPhotos)
        ? p.cargoPhotos.filter((x) => typeof x === "string")
        : [],
      helpers: p.helpers ?? 0,
      budget: p.basketValue == null ? "" : String(p.basketValue),
      duration: p.durationMin == null ? "" : String(p.durationMin),
      task: p.description ?? "",
      instructions: p.description ?? "",
      movingNotes: p.description ?? "",
    },
  };
}
export function newPayload(job: Job, user: User, role: Role) {
  const variants = SUBTYPES[job.service];
  const subtype = variants.find((v) => v.label === job.variant)?.id ?? job.variant;
  return {
    id: job.id,
    status: "pending",
    customerId: user.email,
    customerEmail: user.email,
    customerName: user.name,
    customerPhone: user.phone,
    serviceType: job.service,
    subType: subtype,
    errandCategory: job.service === "errand" ? subtype : undefined,
    description:
      job.service === "errand"
        ? [job.details?.task, isShoppingErrand(subtype ?? "") ? job.details?.storePreference : undefined]
            .filter(Boolean)
            .join(" · ")
        : job.service === "truck"
          ? job.details?.movingNotes
          : job.service === "delivery"
            ? job.details?.instructions
            : undefined,
    cargoPhotos: job.service === "truck" ? job.details?.cargoPhotos : undefined,
    helpers: job.service === "truck" ? job.details?.helpers : undefined,
    extraHelpers: job.service === "truck" ? job.details?.helpers : undefined,
    estimatedFare: job.fareNad,
    pickupAddress: job.from,
    pickup: job.stops?.pickup?.point,
    dropoffAddress: job.to,
    dropoff: job.stops?.destination?.point,
    paymentMethod: role === "business" ? "cash" : "momo",
    scheduleMode: job.scheduledAt ? "later" : "now",
    scheduledAt: job.scheduledAt,
    distanceKm: job.distanceKm ?? 0,
    etaMin: job.etaMin ?? 0,
    createdAt: job.createdAt,
    basketValue:
      subtype === "personal_shopper" ? Number(job.details?.budget) || undefined : undefined,
    durationMin:
      subtype === "queue_sitting" ? Number(job.details?.duration) || undefined : undefined,
    source: role,
    businessId: job.batch ? user.email : undefined,
    businessEmail: job.batch ? user.email : undefined,
    businessName: job.batch ? user.name : undefined,
    batchName: job.batch,
    batchId: job.batch ? job.id : undefined,
    currentStopIndex: job.batch ? 0 : undefined,
    batchStops: job.routeStops?.map((s, i) => ({
      address: s.label,
      coord: s.point,
      notes: job.stopNotes?.[i],
    })),
  };
}

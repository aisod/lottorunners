/** Shared native types and service catalogue. */

export const ROLES = ["customer", "runner", "business", "admin"] as const;

export type Role = (typeof ROLES)[number];

export type ServiceType = "errand" | "ride" | "delivery" | "truck";

export function isShoppingErrand(id: string): boolean {
  return id === "personal_shopper" || id === "pharmacy_runs";
}

export type JobStatus =
  | "pending"
  | "accepted"
  | "en_route"
  | "arrived"
  | "in_progress"
  | "completed"
  | "cancelled";

export type User = { name: string; email: string; phone: string };

export type Job = {
  routeStops?: Stop[];
  etaMin?: number;
  distanceKm?: number;
  batch?: string;
  stopNotes?: string[];
  createdAt?: number;
  dropoffs?: string[];
  stopIndex?: number;
  completedAt?: number;
  runner?: string;
  runnerName?: string;
  vehiclePlate?: string;
  acceptedAt?: number;
  arrivedAt?: number;
  runnerPhone?: string;
  customerPhone?: string;
  rating?: number;
  scheduledAt?: number;
  customer?: string;
  details?: BookingDetails;
  variant?: string;
  stops?: Stops;
  id: string;
  service: ServiceType;
  from: string;
  to: string;
  fareNad: number;
  status: JobStatus;
};

export const SERVICES: Record<ServiceType, { label: string }> = {
  errand: { label: "Errand" },
  ride: { label: "Ride" },
  delivery: { label: "Delivery" },
  truck: { label: "Truck" },
};

export type MapPoint = { lat: number; lng: number };
export type BatchDraft = {
  name: string;
  pickup: string;
  pickupPoint?: MapPoint;
  service: "delivery" | "errand" | "truck";
  stops: { address: string; notes: string; point?: MapPoint; row?: number }[];
  imported: boolean;
};
export const NEW_BATCH: BatchDraft = {
  name: "",
  pickup: "",
  service: "delivery",
  stops: [{ address: "", notes: "" }],
  imported: false,
};
export const WINDHOEK = { lat: -22.5609, lng: 17.0658 };
export type Stop = { label: string; point: MapPoint };
export type Stops = { pickup: Stop | null; destination: Stop | null };

export const RIDES = [
  { id: "standard", label: "Standard Ride" },
  { id: "xl", label: "XL Ride" },
  { id: "women", label: "Women Only" },
  { id: "corporate", label: "Corporate Ride" },
] as const;

export const ERRANDS = [
  {
    id: "personal_shopper",
    hint: "e.g. Checkers Maerua: 2L milk, bread, eggs, washing powder. Prefer Omo if available.",
    overview:
      "We go to any shop, retail or warehouse and buy what's on your list. Photo confirmation and receipt included.",
    label: "Personal Shopper",
    description: "Groceries, gifts, or specific items picked up and delivered.",
  },
  {
    id: "delivery",
    label: "Delivery service",
    description: "Send a parcel, document or business package.",
    overview: "Tell your runner what to collect and who should receive it.",
    hint: "Describe the package and drop-off instructions.",
  },
  {
    id: "queue_sitting",
    hint: "e.g. Home Affairs Windhoek — collect ID. I'll arrive at 11:30, please hold spot from 09:00.",
    overview: "We hold your spot at banks, government offices and stores. Save your valuable time.",
    label: "Queue Sitting",
    description: "We hold your spot in line at banks, clinics, or government offices.",
  },
  {
    id: "documents",
    hint: "e.g. NATIS — renew vehicle license disc. Papers in sealed envelope.",
    overview:
      "Submission, verification and collection at Home Affairs, NATIS, NAMRA and more. Handled with care.",
    label: "Document Services",
    description: "Secure pickup, submission, or stamping of important paperwork.",
  },
  {
    id: "licence_disc",
    label: "Licence-disc assistance",
    description: "Help with vehicle licence-disc collection or renewal.",
    overview: "Describe the licence-disc task and where the runner should go.",
    hint: "e.g. Collect a renewed licence disc from the licensing office.",
  },
  {
    id: "elderly_assistance",
    label: "Elderly assistance",
    description: "Help with a practical task for an older person.",
    overview: "Describe the task, the address and any timing needs.",
    hint: "e.g. Help collect groceries and bring them to the address.",
  },
  {
    id: "pharmacy_runs",
    hint: "e.g. Clicks Maerua — collect a prescription from the pharmacy.",
    overview:
      "Prescription collection and over-the-counter medication delivery from pharmacies across Windhoek.",
    label: "Pharmacy Runs",
    description: "Prescription collection and over-the-counter medication delivery.",
  },
  {
    id: "special_runs",
    hint: "e.g. Pay City of Windhoek water bill, then bring stamped receipt back home.",
    overview:
      "Utility bill payments, license renewals, and dedicated assistance for pensioners and persons with disabilities.",
    label: "Bill Payments",
    description: "In-person municipal, utility, or agency bill payments handled for you.",
  },
  {
    id: "other",
    label: "Other errand",
    description: "Request a task outside the listed services.",
    overview: "Describe the task, the stops and any timing requirements.",
    hint: "What would you like your runner to do?",
  },
] as const;
export type Ride = (typeof RIDES)[number];
export const TRUCKS = [
  {
    id: "small",
    label: "Small Bakkie",
    description: "Perfect for furniture, small appliances, or quick errand deliveries across town.",
    capacity: "750 kg",
  },
  {
    id: "medium",
    label: "Medium Truck (3-Ton)",
    description: "Ideal for moving 1–2 bedroom apartments or heavy office equipment.",
    capacity: "3000 kg",
  },
  {
    id: "large",
    label: "Large Truck (8-Ton+)",
    description: "Full house moves or heavy industrial logistics. Tail-lift available.",
    capacity: "8000 kg+",
  },
] as const;
export type BookingDetails = {
  packageSize: string;
  instructions: string;
  storePreference: string;
  task: string;
  budget: string;
  duration: string;
  movingNotes: string;
  cargoPhotos: string[];
  helpers: number;
};
export const EMPTY_DETAILS: BookingDetails = {
  packageSize: "Document",
  instructions: "",
  storePreference: "",
  task: "",
  budget: "",
  duration: "30",
  movingNotes: "",
  cargoPhotos: [],
  helpers: 0,
};
export type Errand = (typeof ERRANDS)[number];

export type JobDraft = Pick<Job, "service" | "from" | "to"> &
  Partial<Omit<Job, "service" | "from" | "to" | "id" | "status">>;

/** The next step a runner can take. `completed` has none. */
export const NEXT_STATUS: Record<JobStatus, JobStatus | null> = {
  pending: "accepted",
  accepted: "en_route",
  en_route: "arrived",
  arrived: "in_progress",
  in_progress: "completed",
  completed: null,
  cancelled: null,
};

export const STATUS_LABEL: Record<JobStatus, string> = {
  pending: "Waiting for runner",
  accepted: "Runner accepted",
  en_route: "Runner on the way",
  arrived: "Runner arrived",
  in_progress: "Trip in progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

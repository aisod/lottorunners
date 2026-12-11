/**
 * Mock data only: no sign-in and no database yet. When Supabase arrives, replace the contents of
 * `store.tsx` and keep these types, so screens do not change.
 */

export const ROLES = ["customer", "runner", "business", "admin"] as const;

export type Role = (typeof ROLES)[number];

export type ServiceType = "errand" | "ride" | "delivery" | "truck";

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

export const USERS: Record<Role, User> = {
  customer: { name: "Test Customer", email: "customer@lr.test", phone: "+264 81 000 0002" },
  runner: { name: "Test Runner", email: "runner@lr.test", phone: "+264 81 000 0003" },
  business: { name: "Test Business", email: "business@lr.test", phone: "+264 81 000 0004" },
  admin: { name: "Test Admin", email: "admin@lr.test", phone: "+264 81 000 0001" },
};

export const SERVICES: Record<ServiceType, { label: string; fareNad: number }> = {
  errand: { label: "Errand", fareNad: 60 },
  ride: { label: "Ride", fareNad: 45 },
  delivery: { label: "Delivery", fareNad: 58 },
  truck: { label: "Truck", fareNad: 350 },
};

export const DEFAULT_ROUTE = { from: "123 Independence Ave", to: "Maerua Mall" };

export type MapPoint = { lat: number; lng: number };
export type BatchDraft = {
  name: string;
  pickup: string;
  service: "delivery" | "errand" | "truck";
  stops: { address: string; notes: string }[];
  imported: boolean;
};
export const NEW_BATCH: BatchDraft = {
  name: "Weekly pharmacy circuit",
  pickup: "",
  service: "delivery",
  stops: [{ address: "", notes: "" }],
  imported: false,
};
export const BUSINESS_RATES = { delivery: [20, 10], errand: [25, 8], truck: [120, 22] };
export const BUSINESS_PROFILE = {
  company: "Test Business",
  billingEmail: "business@lr.test",
  costCenter: "",
  policy: "",
};
export const HISTORY = [
  ["Delivery • Job #8842", "Completed • Today, 14:20", "185.00"],
  ["Errand • Job #8839", "Completed • Today, 11:45", "320.00"],
  ["Taxi • Job #8833", "Completed • Yesterday, 18:05", "120.00"],
];
export const PERFORMANCE = [
  ["Customer rating", "4.9"],
  ["Avg. pickup time", "4m 12s"],
  ["Acceptance rate", "96%"],
  ["Completion rate", "98%"],
];
export const TRANSACTIONS = [
  { label: "Personal Shopper", date: "Today, 10:32", amount: -85 },
  { label: "Top up — MTC MoMo", date: "Yesterday", amount: 200 },
  { label: "Ride to Maerua Mall", date: "Mon, 14:05", amount: -45 },
];
export const PACKAGES = [
  { title: "Solo", price: 99, perks: "1 user, standard support" },
  { title: "Family", price: 179, perks: "Up to 4 members" },
  { title: "Pensioner", price: 69, perks: "Discounted senior package" },
];
export type Stop = { label: string; point: MapPoint };
export type Stops = { pickup: Stop | null; destination: Stop | null };
export const HOME_LOCATION = {
  label: "Home",
  address: "123 Independence Ave, Windhoek",
  point: { lat: -22.5609, lng: 17.0658 },
};

export const NEARBY_RUNNERS = [
  { name: "Tangeni", point: { lat: -22.558, lng: 17.064 } },
  { name: "Selma", point: { lat: -22.564, lng: 17.07 } },
  { name: "Petrus", point: { lat: -22.556, lng: 17.071 } },
];

export const PLACES: Stop[] = [
  { label: HOME_LOCATION.address, point: HOME_LOCATION.point },
  { label: "Maerua Mall, Windhoek", point: { lat: -22.5839, lng: 17.0943 } },
  { label: "Wernhil Park, Windhoek", point: { lat: -22.5688, lng: 17.0791 } },
  { label: "The Grove Mall, Windhoek", point: { lat: -22.6224, lng: 17.0931 } },
  { label: "Home Affairs, Windhoek", point: { lat: -22.5618, lng: 17.0842 } },
];

export const RIDES = [
  { id: "standard", label: "Standard Ride", eta: "3 min away", price: 45, oldPrice: 55 },
  { id: "xl", label: "XL Ride", eta: "6 min away", price: 85 },
  { id: "women", label: "Women Only", eta: "5 min away", price: 50 },
  { id: "corporate", label: "Corporate Ride", eta: "8 min away", price: 120 },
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
] as const;
export type Ride = (typeof RIDES)[number];
export const TRUCKS = [
  {
    id: "small",
    label: "Small Bakkie",
    description: "Perfect for furniture, small appliances, or quick errand deliveries across town.",
    capacity: "750 kg",
    base: 250,
  },
  {
    id: "medium",
    label: "Medium Truck (3-Ton)",
    description: "Ideal for moving 1–2 bedroom apartments or heavy office equipment.",
    capacity: "3000 kg",
    base: 850,
  },
  {
    id: "large",
    label: "Large Truck (8-Ton+)",
    description: "Full house moves or heavy industrial logistics. Tail-lift available.",
    capacity: "8000 kg+",
    base: 1950,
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
  helpers: 0,
};
export type Errand = (typeof ERRANDS)[number];

export type JobDraft = Pick<Job, "service" | "from" | "to"> &
  Partial<Omit<Job, "service" | "from" | "to" | "id" | "status">>;

export const SAMPLE_JOBS: Job[] = [
  {
    id: "job-1",
    service: "delivery",
    ...DEFAULT_ROUTE,
    fareNad: SERVICES.delivery.fareNad,
    status: "pending",
  },
];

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
  accepted: "Accepted",
  en_route: "On the way",
  arrived: "Arrived",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

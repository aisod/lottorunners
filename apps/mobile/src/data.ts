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
  | "completed";

export type User = { name: string; email: string; phone: string };

export type Job = {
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

export type JobDraft = { service: ServiceType; from: string; to: string };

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
};

export const STATUS_LABEL: Record<JobStatus, string> = {
  pending: "Waiting for runner",
  accepted: "Accepted",
  en_route: "On the way",
  arrived: "Arrived",
  in_progress: "In progress",
  completed: "Completed",
};

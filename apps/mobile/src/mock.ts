import type { Role, User, Job, Stop } from "./data";
import { formatLocalDate } from "./format-date";
export const USERS: Record<Role, User> = {
  customer: { name: "Test Customer", email: "customer@lr.test", phone: "+264 81 000 0002" },
  runner: { name: "Test Runner", email: "runner@lr.test", phone: "+264 81 000 0003" },
  business: { name: "Test Business", email: "business@lr.test", phone: "+264 81 000 0004" },
  admin: { name: "Test Admin", email: "admin@lr.test", phone: "+264 81 000 0001" },
};

export const DEFAULT_ROUTE = { from: "123 Independence Ave", to: "Maerua Mall" };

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

function recentDate(daysAgo: number, hour: number, minute: number) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, minute, 0, 0);
  return date.getTime();
}
const errandCompleted = recentDate(1, 10, 32);
const rideCompleted = recentDate(3, 14, 5);
export const TRANSACTIONS = [
  {
    label: "Shopping at Wernhil Park",
    date: formatLocalDate(new Date(errandCompleted)),
    amount: -85,
  },
  { label: "Ride to Maerua Mall", date: formatLocalDate(new Date(rideCompleted)), amount: -45 },
];
export const CUSTOMER_NOTICES = [
  {
    id: "demo-shopping-complete",
    title: "Your shopping arrived",
    body: "Your Wernhil Park errand is complete. You can rate your runner in Activity.",
    created_at: new Date(errandCompleted).toISOString(),
    read_at: null,
  },
  {
    id: "demo-ride-complete",
    title: "Ride to Maerua Mall completed",
    body: "Your N$ 45.00 payment appears in Wallet.",
    created_at: new Date(rideCompleted).toISOString(),
    read_at: new Date(rideCompleted).toISOString(),
  },
];

export const PACKAGES = [
  { title: "Solo", price: 99, perks: "1 user, standard support" },
  { title: "Family", price: 179, perks: "Up to 4 members" },
  { title: "Pensioner", price: 69, perks: "Discounted senior package" },
];

export const HOME_LOCATION = {
  label: "Home",
  address: "Example pickup, Windhoek",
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

export const SAMPLE_JOBS: Job[] = [
  {
    id: "demo-shopping",
    service: "errand",
    variant: "Personal Shopper",
    customer: USERS.customer.email,
    from: PLACES[2].label,
    to: PLACES[0].label,
    stops: { pickup: PLACES[2], destination: PLACES[0] },
    runnerName: "Selma",
    fareNad: 85,
    status: "completed",
    createdAt: errandCompleted - 45 * 60000,
    completedAt: errandCompleted,
  },
  {
    id: "demo-ride",
    service: "ride",
    variant: "Standard Ride",
    customer: USERS.customer.email,
    from: PLACES[0].label,
    to: PLACES[1].label,
    stops: { pickup: PLACES[0], destination: PLACES[1] },
    runnerName: "Tangeni",
    fareNad: 45,
    status: "completed",
    rating: 5,
    createdAt: rideCompleted - 20 * 60000,
    completedAt: rideCompleted,
  },
  {
    id: "job-1",
    service: "delivery",
    ...DEFAULT_ROUTE,
    fareNad: 58,
    status: "pending",
  },
];

export const TRUCK_BASE: Record<string, number> = { small: 250, medium: 850, large: 1950 };

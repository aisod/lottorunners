/**
 * Local test accounts for offline dev mode (VITE_ALLOW_LOCAL_DEV=true, no Supabase URL).
 * Runs only in `bun run dev` builds; production builds never load this file.
 * Fake accounts with a shared test password. Never use these values anywhere real.
 */

const USERS_KEY = "lr-users-v1";

export const DEV_SEED_PASSWORD = "LocalTest123!";

type SeedUser = {
  email: string;
  password: string;
  roles: ("customer" | "runner" | "business" | "admin")[];
  primaryRole: "customer" | "runner" | "business" | "admin";
  displayName: string;
  phone: string;
  runnerStatus?: "in_progress" | "approved";
  runnerStage?: "documents" | "dashboard";
};

export const DEV_SEED_USERS: SeedUser[] = [
  {
    email: "customer@lr.test",
    password: DEV_SEED_PASSWORD,
    roles: ["customer"],
    primaryRole: "customer",
    displayName: "Test Customer",
    phone: "+264810000001",
  },
  {
    email: "runner@lr.test",
    password: DEV_SEED_PASSWORD,
    roles: ["customer", "runner"],
    primaryRole: "runner",
    displayName: "Test Runner (approved)",
    phone: "+264810000002",
    runnerStatus: "approved",
    runnerStage: "dashboard",
  },
  {
    email: "newrunner@lr.test",
    password: DEV_SEED_PASSWORD,
    roles: ["customer", "runner"],
    primaryRole: "runner",
    displayName: "Test Runner (onboarding)",
    phone: "+264810000003",
    runnerStatus: "in_progress",
    runnerStage: "documents",
  },
  {
    email: "business@lr.test",
    password: DEV_SEED_PASSWORD,
    roles: ["customer", "business"],
    primaryRole: "business",
    displayName: "Test Business",
    phone: "+264810000004",
  },
  {
    email: "admin@lr.test",
    password: DEV_SEED_PASSWORD,
    roles: ["admin", "customer"],
    primaryRole: "admin",
    displayName: "Test Admin",
    phone: "+264810000005",
  },
];

/** Adds any missing seed accounts to this browser. Leaves existing accounts untouched. */
export function seedLocalDevUsers(storage: Storage): number {
  let existing: { email?: string }[] = [];
  try {
    const parsed = JSON.parse(storage.getItem(USERS_KEY) ?? "[]");
    existing = Array.isArray(parsed) ? parsed : [];
  } catch {
    existing = [];
  }

  const known = new Set(existing.map((user) => user.email));
  const missing = DEV_SEED_USERS.filter((user) => !known.has(user.email));
  if (missing.length === 0) return 0;

  storage.setItem(USERS_KEY, JSON.stringify([...existing, ...missing]));
  return missing.length;
}

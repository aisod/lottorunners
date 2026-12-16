import type { Role } from "./data";

export function signupProfile(name: string, phone: string, role: Exclude<Role, "admin">) {
  const displayName = name.trim();
  if (!displayName)
    throw new Error(role === "business" ? "Enter your company name." : "Enter your name.");
  if (displayName.length > 120) throw new Error("Name must be 120 characters or fewer.");
  return {
    display_name: displayName,
    phone,
    roles: role === "customer" ? role : "customer," + role,
    primary_role: role,
  };
}

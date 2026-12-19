import { toNamibiaE164 } from "./format";

type Draft = { role: "customer" | "runner" | "business"; name: string; email: string; phone: string; password: string; confirm: string };
export const signupDraft: Draft = { role: "customer", name: "", email: "", phone: "", password: "", confirm: "" };
export function validateSignup(draft: Draft): Partial<Record<"name" | "email" | "phone" | "password" | "confirm", string>> {
  const errors: Partial<Record<"name" | "email" | "phone" | "password" | "confirm", string>> = {};
  if (!draft.name.trim()) errors.name = draft.role === "business" ? "Enter your company name." : "Enter your name.";
  else if (draft.name.trim().length > 120) errors.name = "Name must be 120 characters or fewer.";
  if (!/^\S+@\S+\.\S+$/.test(draft.email.trim())) errors.email = "Enter a valid email address.";
  if (!toNamibiaE164(draft.phone)) errors.phone = "Enter a valid Namibia mobile number.";
  if (draft.password.length < 8) errors.password = "Use at least eight characters.";
  if (draft.confirm !== draft.password || !draft.confirm) errors.confirm = "Passwords must match.";
  return errors;
}

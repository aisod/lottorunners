import { getSupabaseClient } from "@/lib/supabase/client";
import { getAppPublicOrigin } from "@/lib/supabase/config";
import { requestPasswordResetRemote } from "@/lib/supabase/profiles-remote";

type Purpose = "signup" | "magiclink" | "recovery";
type Challenge = { email: string; purpose: Purpose; resendAt: number };
const pendingKey = "lr-email-challenge";

// Only the recipient and resend timing survive a reload in this tab.
export function rememberChallenge(email: string, purpose: Purpose) {
  const challenge: Challenge = { email, purpose, resendAt: Date.now() + 60_000 };
  sessionStorage.setItem(pendingKey, JSON.stringify(challenge));
  return { ok: true as const, homePath: "/customer/verify" };
}

export function pendingChallenge(): Challenge | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(pendingKey) ?? "null");
    if (
      typeof value?.email === "string" &&
      ["signup", "magiclink", "recovery"].includes(value.purpose) &&
      Number.isFinite(value.resendAt)
    ) {
      return value;
    }
  } catch {
    // An unavailable or malformed tab cache cannot authorize a sign-in.
  }
  return null;
}

export function clearChallenge() {
  sessionStorage.removeItem(pendingKey);
}

export async function sendEmailCode(address: string, purpose: Purpose) {
  const email = address.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter a valid email address.");
  }
  const client = getSupabaseClient();
  if (!client) throw new Error("Email verification is unavailable offline.");
  const options = { emailRedirectTo: `${getAppPublicOrigin()}/customer/verify` };
  if (purpose === "recovery") {
    // Start PKCE in the browser that will open the link and hold the verifier.
    const result = await requestPasswordResetRemote(email);
    if (!result.ok) throw new Error(result.error);
  } else {
    const { error } =
      purpose === "signup"
        ? await client.auth.resend({ type: "signup", email, options })
        : await client.auth.signInWithOtp({
            email,
            options: { ...options, shouldCreateUser: false },
          });
    if (error)
      throw new Error("Could not send a code. Check your email address and try again later.");
  }
  return rememberChallenge(email, purpose);
}

export async function verifyEmailCode(code: string) {
  const challenge = pendingChallenge();
  if (!challenge) throw new Error("Request a new code first.");
  if (!/^\d{6}$/.test(code)) throw new Error("Enter the six-digit code.");
  const client = getSupabaseClient();
  if (!client) throw new Error("Email verification is unavailable offline.");
  const { email, purpose } = challenge;
  const { data, error } = await client.auth.verifyOtp({
    email,
    token: code,
    type: purpose === "recovery" ? "recovery" : "email",
  });
  if (error || !data.session || data.session.user.email?.toLowerCase() !== email) {
    throw new Error(
      "This code is invalid or expired. Check your latest email or request a new code.",
    );
  }
  clearChallenge();
  return purpose;
}

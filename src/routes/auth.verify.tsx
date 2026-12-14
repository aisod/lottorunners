import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import logo from "@/assets/lotto-runners-logo.png";
import { CustomerPageShell } from "@/components/customer-page-shell";
import { Button } from "@/components/ui/button";
import {
  clearChallenge,
  pendingChallenge,
  sendEmailCode,
  verifyEmailCode,
} from "@/lib/auth/email-code";
import { getAuthSession } from "@/lib/auth-session";
import { refreshAuthSessionFromProfile } from "@/lib/auth-users";
import { getRoleHomePath } from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const Route = createFileRoute("/auth/verify")({
  beforeLoad: () => {
    throw redirect({ to: "/customer/verify" });
  },
});

async function verifiedHome() {
  if (!(await refreshAuthSessionFromProfile(true))) return null;
  const session = getAuthSession();
  return session && getRoleHomePath(session.activeRole);
}

export function CustomerVerifyPage() {
  const navigate = useNavigate();
  const [challenge, setChallenge] = useState(pendingChallenge);
  const [digits, setDigits] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const configured = isSupabaseConfigured();

  useEffect(() => {
    if (!challenge) return;
    const tick = () => setSeconds(Math.max(0, Math.ceil((challenge.resendAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [challenge]);

  useEffect(() => {
    // Supabase consumes the confirmation or magic link automatically in this browser.
    if (!configured || challenge?.purpose === "recovery") return;
    let active = true;
    void verifiedHome()
      .then((home) => {
        if (!active || !home) return;
        clearChallenge();
        return navigate({ to: home, replace: true });
      })
      .catch(() => {
        if (active) setError("Unable to open your account. Try signing in again.");
      });
    return () => {
      active = false;
    };
  }, [challenge, configured, navigate]);

  async function submit(resend: boolean) {
    if (busy || !challenge || (resend && Date.now() < challenge.resendAt)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (resend) {
        await sendEmailCode(challenge.email, challenge.purpose);
        setChallenge(pendingChallenge());
        setDigits("");
        setNotice("Check your inbox for a new code.");
        return;
      }
      const purpose = await verifyEmailCode(digits);
      const home = purpose === "recovery" ? "/customer/reset-password" : await verifiedHome();
      if (!home) throw new Error("Email verified. Please sign in again to load your profile.");
      await navigate({ to: home, replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Verification failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <CustomerPageShell width="sm" variant="auth">
      <div className="mx-2 space-y-5 rounded-3xl border border-border bg-card p-6 text-center shadow-lg">
        <img src={logo} alt="Lotto Runners" className="mx-auto h-20 w-20 object-contain" />
        <h1 className="text-2xl font-bold tracking-tight">Verify your account</h1>
        {configured && challenge ? (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit(false);
            }}
          >
            <p className="text-sm text-muted-foreground">
              Enter the 6-digit code sent to{" "}
              <strong className="break-all text-foreground">{challenge.email}</strong> or open the
              link in your email.
            </p>
            <label htmlFor="email-code" className="sr-only">
              Verification code
            </label>
            <input
              id="email-code"
              value={digits}
              onChange={(event) => setDigits(event.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              className="h-14 w-full rounded-xl border border-border bg-background text-center text-2xl font-bold tracking-[0.3em] focus:border-primary"
              disabled={busy}
            />
            {notice && (
              <p role="status" className="text-sm">
                {notice}
              </p>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={busy || digits.length !== 6}
            >
              Verify
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={busy || seconds > 0}
              onClick={() => void submit(true)}
            >
              {seconds ? `Resend in ${seconds}s` : "Resend code"}
            </Button>
          </form>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            {configured
              ? error || "Request a code from the sign-in screen to continue."
              : "Email verification is unavailable offline."}
          </p>
        )}
        <Link
          to="/customer/signin"
          onClick={clearChallenge}
          className="inline-block text-sm font-semibold text-primary hover:underline"
        >
          Back to sign in
        </Link>
      </div>
    </CustomerPageShell>
  );
}

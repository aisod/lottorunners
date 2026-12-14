import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { Lock, Mail } from "lucide-react";
import { useState } from "react";
import logo from "@/assets/lotto-runners-logo.png";
import { AuthField } from "@/components/auth-field";
import { CustomerPageShell } from "@/components/customer-page-shell";
import { Button } from "@/components/ui/button";
import { canRunClientAuthGuard } from "@/lib/auth/client-only-guard";
import { sendEmailCode } from "@/lib/auth/email-code";
import { ensureSupabaseAuthSession, isCloudAuthAbsent } from "@/lib/auth/ensure-session";
import { clearAuthSession, clearPendingAuth, getAuthSession } from "@/lib/auth-session";
import { loginUser } from "@/lib/auth-users";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getRoleHomePath } from "@/lib/store";

export const Route = createFileRoute("/customer/signin")({
  validateSearch: (search: Record<string, unknown>): { reason?: string; role?: string } => ({
    reason: typeof search.reason === "string" ? search.reason : undefined,
    role: typeof search.role === "string" ? search.role : undefined,
  }),
  beforeLoad: async ({ search }) => {
    if (!canRunClientAuthGuard()) return;

    clearPendingAuth();

    // Only clear lr-auth when cloud tokens are truly gone (JWT may still be refreshing after reload).
    if (search.reason === "session_expired" && (await isCloudAuthAbsent())) {
      clearAuthSession();
      return;
    }

    const session = getAuthSession();
    if (!session) return;

    if (isSupabaseConfigured()) {
      const authed = await ensureSupabaseAuthSession();
      if (!authed) {
        clearAuthSession();
        return;
      }
    }

    throw redirect({ to: getRoleHomePath(session.activeRole) });
  },
  component: CustomerSignInPage,
});

function sessionExpiredNotice(role?: string): string {
  switch (role) {
    case "admin":
      return "Your server session expired. Sign in again to access the admin console.";
    case "business":
      return "Your server session expired. Sign in again to view and manage your dispatches.";
    case "runner":
      return "Your server session expired. Sign in again to accept jobs and share live location.";
    case "customer":
      return "Your server session expired. Sign in again to continue your booking.";
    default:
      return "Your server session expired. Sign in again to continue.";
  }
}

function CustomerSignInPage() {
  const navigate = useNavigate();
  const { reason, role } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const sessionNotice =
    reason === "session_expired" ? sessionExpiredNotice(role) : null;

  async function sendCode() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await sendEmailCode(email, "magiclink");
      await navigate({ to: result.homePath });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not send a sign-in code.");
    } finally {
      setSubmitting(false);
    }
  }

  const signIn = () => {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    void loginUser({ email, password }).then((result) => {
      setSubmitting(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      navigate({ to: result.homePath });
    });
  };

  return (
    <CustomerPageShell width="sm" variant="auth">
      <div className="flex flex-col px-2 py-4 sm:px-4">
        <div className="w-full overflow-hidden rounded-3xl border border-border/80 bg-card shadow-[0_8px_40px_-12px_oklch(0.35_0.08_258/0.18)]">
          <div className="space-y-5 px-5 pb-6 pt-6 sm:px-6">
            <div className="text-center">
              <img src={logo} alt="Lotto Runners" className="mx-auto h-20 w-20 object-contain" />
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground">Welcome back</h1>
              <p className="mt-1.5 text-sm text-muted-foreground">Sign in to continue with Lotto Runners</p>
            </div>

            {sessionNotice ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-950">
                {sessionNotice}
              </p>
            ) : null}

            <div className="space-y-3">
              <AuthField
                id="signin-email"
                icon={Mail}
                label="Email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              <AuthField
                id="signin-password"
                icon={Lock}
                label="Password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                className="text-sm font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                onClick={() => navigate({ to: "/customer/forgot-password" })}
              >
                Forgot your password?
              </button>
            </div>

            {error ? <p className="text-sm text-destructive">{error}</p> : null}

            <Button
              className="h-12 w-full rounded-xl text-base font-semibold"
              onClick={signIn}
              disabled={submitting}
            >
              {submitting ? "Signing in…" : "Sign in"}
            </Button>

            {isSupabaseConfigured() && (
              <Button
                className="h-12 w-full text-base"
                variant="outline"
                disabled={submitting}
                onClick={sendCode}
              >
                Email me a sign-in code
              </Button>
            )}

            <p className="text-center text-sm text-muted-foreground">
              Don&apos;t have an account?{" "}
              <Link to="/customer/welcome" className="font-semibold text-primary hover:underline">
                Sign up
              </Link>
            </p>
          </div>
        </div>
      </div>
    </CustomerPageShell>
  );
}

import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect } from "react";
import { RoutePendingScreen } from "@/components/route-pending-screen";
import { canRunClientAuthGuard } from "@/lib/auth/client-only-guard";
import { guardCloudSessionForRole } from "@/lib/auth/require-cloud-session";
import { getAuthSession } from "@/lib/auth-session";
import { useCustomerApp } from "@/lib/customer-store";
import { getRoleHomePath } from "@/lib/store";

const PUBLIC_CUSTOMER_AUTH_PATHS = new Set([
  "/customer/welcome",
  "/customer/signin",
  "/customer/forgot-password",
  "/customer/reset-password",
  "/customer/onboarding-login",
  "/customer/verify",
]);

export const Route = createFileRoute("/customer")({
  // Auth lives in browser storage: render client-only so the guard runs before paint.
  ssr: false,
  pendingComponent: RoutePendingScreen,
  beforeLoad: async ({ location }) => {
    if (!canRunClientAuthGuard()) return;

    const path = location.pathname.replace(/\/$/, "") || "/";
    const session = getAuthSession();

    if (PUBLIC_CUSTOMER_AUTH_PATHS.has(path)) {
      if (session && session.activeRole !== "customer") {
        throw redirect({ to: getRoleHomePath(session.activeRole) });
      }
      return;
    }

    if (!session) {
      throw redirect({ to: "/customer/signin" });
    }

    if (session.activeRole !== "customer") {
      throw redirect({ to: getRoleHomePath(session.activeRole) });
    }

    await guardCloudSessionForRole("customer");

    if (path === "/customer") {
      throw redirect({ to: getRoleHomePath("customer") });
    }
  },
  component: CustomerLayout,
});

function CustomerLayout() {
  const hydrateHistory = useCustomerApp((s) => s.hydrateHistory);
  const hydrateBookingDraft = useCustomerApp((s) => s.hydrateBookingDraft);

  useEffect(() => {
    hydrateHistory();
    hydrateBookingDraft();
  }, [hydrateHistory, hydrateBookingDraft]);

  return <Outlet />;
}

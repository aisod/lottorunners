import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { BusinessConsoleShell } from "@/components/console-shell";
import { RoutePendingScreen } from "@/components/route-pending-screen";
import { canRunClientAuthGuard } from "@/lib/auth/client-only-guard";
import { guardCloudSessionForRole } from "@/lib/auth/require-cloud-session";
import { getAuthSession } from "@/lib/auth-session";
import { getRoleHomePath } from "@/lib/store";

export const Route = createFileRoute("/business")({
  // Auth lives in browser storage: render client-only so the guard runs before paint.
  ssr: false,
  pendingComponent: RoutePendingScreen,
  beforeLoad: async ({ location }) => {
    if (!canRunClientAuthGuard()) return;

    const session = getAuthSession();
    if (!session) {
      throw redirect({ to: "/customer/signin" });
    }

    if (session.activeRole !== "business") {
      throw redirect({ to: getRoleHomePath(session.activeRole) });
    }

    await guardCloudSessionForRole("business");

    const path = location.pathname.replace(/\/$/, "") || "/";
    if (path === "/business") {
      throw redirect({ to: "/business/dashboard" });
    }
  },
  component: BusinessLayout,
});

function BusinessLayout() {
  return (
    <BusinessConsoleShell>
      <Outlet />
    </BusinessConsoleShell>
  );
}

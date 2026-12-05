import { createFileRoute, redirect } from "@tanstack/react-router";
import logo from "@/assets/lotto-runners-logo.png";
import { canRunClientAuthGuard } from "@/lib/auth/client-only-guard";
import { getAuthSession } from "@/lib/auth-session";
import { getRoleHomePath } from "@/lib/store";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    if (!canRunClientAuthGuard()) return;

    const session = getAuthSession();
    if (session) {
      throw redirect({ to: getRoleHomePath(session.activeRole) });
    }

    throw redirect({ to: "/customer/signin" });
  },
  component: RootEntryRedirect,
});

function RootEntryRedirect() {
  return (
    <main
      className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background px-6 text-center"
      aria-busy="true"
    >
      <img src={logo} alt="Lotto Runners" className="h-20 w-20 object-contain" />
      <p className="text-sm font-medium text-muted-foreground">Opening Lotto Runners…</p>
    </main>
  );
}

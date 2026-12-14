import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ArrowLeft, Mail, MailOpen } from "lucide-react";
import { useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import { canRunClientAuthGuard } from "@/lib/auth/client-only-guard";
import { guardCloudSessionForRole } from "@/lib/auth/require-cloud-session";
import { getAuthenticatedRole } from "@/lib/auth-session";
import { InboxContext } from "@/lib/notifications";
import { getRoleHomePath } from "@/lib/store";

export const Route = createFileRoute("/notifications")({
  ssr: false,
  beforeLoad: async () => {
    if (!canRunClientAuthGuard()) return;
    const role = getAuthenticatedRole();
    if (!role) throw redirect({ to: "/customer/signin" });
    await guardCloudSessionForRole(role);
  },
  component: Notifications,
});

function Notifications() {
  const { rows, markRead, state } = useContext(InboxContext);
  const [permission, setPermission] = useState(() =>
    typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  );
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const role = getAuthenticatedRole();
  const unread = rows.filter((row) => !row.read_at).length;

  async function enable() {
    try {
      setPermission(await Notification.requestPermission());
    } catch {
      setPermission("unsupported");
    }
  }
  async function read(id: string) {
    if (!markRead || saving) return;
    setFailed(false);
    setSaving(true);
    setFailed(!(await markRead(id)));
    setSaving(false);
  }
  return (
    <main className="mx-auto min-h-dvh max-w-xl space-y-4 px-4 pt-5 pb-24">
      <header className="flex items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <Link to={role ? getRoleHomePath(role) : "/"} aria-label="Home">
            <ArrowLeft />
          </Link>
        </Button>
        <h1 className="flex-1 text-xl font-bold text-primary">Notifications</h1>
        <span className="text-sm font-semibold" aria-live="polite">
          {unread} unread
        </span>
      </header>
      <section className="space-y-3 rounded-2xl bg-secondary p-4 text-sm">
        {state === "loading" && <p>Loading notifications…</p>}
        {state === "off" && <p>Notifications are unavailable. Live alerts are off.</p>}
        {state === "ready" && <p>Live alerts are offline. You can still read your inbox.</p>}
        {state === "live" && (
          <>
            {permission === "default" && (
              <>
                <p>Get job updates while Lotto Runners is open.</p>
                <Button onClick={enable}>Enable browser alerts</Button>
              </>
            )}
            {permission === "granted" && <p>Browser alerts are on while the app is open.</p>}
            {permission === "denied" && <p>Alerts are blocked in your browser settings.</p>}
            {permission === "unsupported" && <p>Browser alerts are unavailable on this device.</p>}
          </>
        )}
      </section>
      {failed && <p role="alert">Could not mark the notification as read. Try again.</p>}
      {!rows.length && (state === "ready" || state === "live") && (
        <p className="py-8 text-center text-muted-foreground">You’re all caught up.</p>
      )}
      <ul className="space-y-3">
        {rows.map((row) => {
          const Icon = row.read_at ? MailOpen : Mail;
          return (
            <li key={row.id} className="flex gap-3 rounded-2xl border bg-card p-4">
              <Icon className="mt-1 size-5 shrink-0 text-primary" />
              <div className="min-w-0 space-y-1 break-words">
                <h2 className="font-bold">{row.title}</h2>
                <p className="text-sm">{row.body}</p>
                <time className="text-xs text-muted-foreground" dateTime={row.created_at}>
                  {new Date(row.created_at).toLocaleString()}
                </time>
                {!row.read_at && (
                  <div>
                    <Button
                      variant="link"
                      className="px-0"
                      disabled={saving}
                      onClick={() => read(row.id)}
                    >
                      Mark read
                    </Button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

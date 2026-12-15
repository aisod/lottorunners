import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { useContext, useEffect, useState, type ReactNode } from "react";
import { connectInbox, InboxContext, type Inbox } from "@/lib/notifications";
import { getSupabaseClient } from "@/lib/supabase/client";

export function NotificationCenter({ children }: { children: ReactNode }) {
  const [inbox, setInbox] = useState<Inbox>({ rows: [], state: "loading" });
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setInbox({ rows: [], state: "off" });
      return;
    }
    let current: string | null = null;
    let stop: (() => void) | undefined;
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      const user = session?.user.id;
      if (user && current === user) return;
      current = user ?? null;
      stop?.();
      stop = undefined;
      if (user) stop = connectInbox(client, user, setInbox);
      else setInbox({ rows: [], state: "off" });
    });
    return () => {
      data.subscription.unsubscribe();
      stop?.();
    };
  }, []);
  return <InboxContext.Provider value={inbox}>{children}</InboxContext.Provider>;
}

export function NotificationLink({ compact = false }: { compact?: boolean }) {
  const { rows } = useContext(InboxContext);
  const count = rows.filter((row) => !row.read_at).length;
  return (
    <Link
      to="/notifications"
      aria-label={`Notifications, ${count} unread`}
      className={
        compact
          ? "relative flex size-10 shrink-0 items-center justify-center rounded-full text-primary hover:bg-secondary"
          : "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-primary hover:bg-secondary"
      }
    >
      <Bell className="size-5" />
      {!compact && "Notifications"}
      {count > 0 && (
        <span
          className={`rounded-full bg-primary px-1.5 text-xs text-primary-foreground ${compact ? "absolute top-0 right-0" : "ml-auto"}`}
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext } from "react";

export type Notice = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  created_at: string;
  read_at: string | null;
};

export type Inbox = {
  rows: Notice[];
  state: "loading" | "off" | "ready" | "live";
  markRead?: (id: string) => Promise<boolean>;
};
export const InboxContext = createContext<Inbox>({ rows: [], state: "loading" });

export function browserAlert(row: Notice) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const options = { body: row.body, tag: row.id };
  try {
    new Notification(row.title, options);
  } catch {
    // Some mobile browsers can only display alerts through the existing PWA worker.
    void navigator.serviceWorker
      ?.getRegistration()
      .then((registration) => registration?.showNotification(row.title, options))
      .catch(() => {});
  }
}

// One subscription per signed-in user, independent of which route is open.
export function connectInbox(
  client: SupabaseClient,
  userId: string,
  publish: (value: Inbox) => void,
  notify = browserAlert,
) {
  let active = true;
  let channel: ReturnType<SupabaseClient["channel"]> | undefined;
  let state: Inbox["state"] = "loading";
  const rows = new Map<string, Notice>();
  function emit() {
    if (!active) return;
    publish({
      rows: [...rows.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
      state,
      markRead,
    });
  }
  async function markRead(id: string) {
    const row = rows.get(id);
    if (!active || !row || row.read_at) return false;
    const read_at = new Date().toISOString();
    try {
      const { error } = await client
        .from("notifications")
        .update({ read_at })
        .eq("user_id", userId)
        .eq("id", id)
        .select("id")
        .single();
      if (error || !active) return false;
      rows.set(id, { ...row, read_at });
      emit();
      return true;
    } catch {
      return false;
    }
  }
  async function refresh() {
    try {
      const { data, error } = await client
        .from("notifications")
        .select("id,user_id,title,body,created_at,read_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .returns<Notice[]>();
      if (!active || error) return false;
      // Never let a delayed snapshot undo a read or drop a concurrent insert.
      for (const row of data) {
        if (row.user_id === userId && !rows.get(row.id)?.read_at) rows.set(row.id, row);
      }
      emit();
      return true;
    } catch {
      return false;
    }
  }
  async function start() {
    // Check the table first. Older deployments do not have it yet.
    const available = await refresh();
    if (!active) return;
    state = available ? "ready" : "off";
    emit();
    if (!available) return;
    try {
      channel = client.channel("notifications-" + userId);
      channel
        .on<Notice>(
          "postgres_changes",
          { event: "*", schema: "public", table: "notifications", filter: "user_id=eq." + userId },
          (event) => {
            if (!active || event.eventType === "DELETE" || event.new.user_id !== userId) return;
            const row = event.new;
            const previous = rows.get(row.id);
            if (previous?.read_at) return;
            rows.set(row.id, row);
            emit();
            if (event.eventType === "INSERT" && !previous && !row.read_at) notify(row);
          },
        )
        .on("system", {}, (message) => {
          // A channel can join even when Postgres Changes is not published.
          if (!active || message?.extension !== "postgres_changes") return;
          state = message.status === "ok" ? "live" : "ready";
          emit();
        })
        .subscribe((status) => {
          if (!active) return;
          state = status === "SUBSCRIBED" ? "live" : "ready";
          emit();
          if (state === "live") void refresh();
        });
    } catch {
      // The inbox remains readable without Realtime.
    }
  }
  emit();
  void start();
  const onFocus = () => {
    if (state === "ready" || state === "live") void refresh();
  };
  window.addEventListener("focus", onFocus);
  return () => {
    active = false;
    window.removeEventListener("focus", onFocus);
    if (channel) void client.removeChannel(channel).catch(() => {});
  };
}

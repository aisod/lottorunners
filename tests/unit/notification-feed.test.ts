import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { browserAlert, connectInbox, type Inbox, type Notice } from "@/lib/notifications";

const row: Notice = {
  id: "one",
  user_id: "customer",
  title: "Job accepted",
  body: "A runner accepted your booking.",
  created_at: "2026-12-15T12:00:00Z",
  read_at: null,
};

function fakeClient() {
  const snapshot = { data: [row], error: null };
  const result = vi.fn().mockResolvedValue(snapshot);
  const save = vi.fn().mockResolvedValue({ error: null });
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    returns: result,
    update: vi.fn().mockReturnThis(),
    single: save,
  };
  const channel = {
    on: vi.fn().mockReturnThis(),
    subscribe: vi.fn().mockReturnThis(),
  };
  const client = {
    from: vi.fn().mockReturnValue(query),
    channel: vi.fn().mockReturnValue(channel),
    removeChannel: vi.fn().mockResolvedValue("ok"),
  };
  const notify = vi.fn();
  let inbox: Inbox = { rows: [], state: "loading" };
  return {
    client,
    query,
    channel,
    notify,
    start: () =>
      connectInbox(
        client as unknown as SupabaseClient,
        "customer",
        (next) => (inbox = next),
        notify,
      ),
    value: () => inbox,
    send: (eventType: string, notice: Notice) =>
      channel.on.mock.calls[0][2]({ eventType, new: notice }),
    status: (value: string) => channel.subscribe.mock.calls[0][0](value),
  };
}

describe("signed-in inbox", () => {
  it("scopes both the initial read and the channel, and alerts once per new unread insert", async () => {
    const feed = fakeClient();
    const stop = feed.start();
    await vi.waitFor(() => expect(feed.value().state).toBe("ready"));
    expect(feed.query.eq).toHaveBeenCalledWith("user_id", "customer");
    expect(feed.channel.on.mock.calls[0][1]).toMatchObject({
      filter: "user_id=eq.customer",
      table: "notifications",
    });
    feed.status("SUBSCRIBED");
    expect(feed.value().state).toBe("live");
    expect(feed.notify).not.toHaveBeenCalled();
    feed.send("INSERT", { ...row, id: "foreign", user_id: "runner" });
    const event = { ...row, id: "two", created_at: "2026-12-15T14:00:00Z" };
    feed.send("INSERT", event);
    feed.send("INSERT", event);
    feed.send("UPDATE", { ...event, read_at: event.created_at });
    await Promise.resolve();
    expect(feed.value().rows.map((r) => r.id)).toEqual(["two", "one"]);
    expect(feed.value().rows[0].read_at).toBe(event.created_at);
    expect(feed.notify).toHaveBeenCalledExactlyOnceWith(event);
    stop();
    feed.send("INSERT", { ...row, id: "late" });
    expect(feed.notify).toHaveBeenCalledTimes(1);
    expect(feed.client.removeChannel).toHaveBeenCalledWith(feed.channel);
  });

  it("marks only owned rows and waits for acknowledgement", async () => {
    const feed = fakeClient();
    const stop = feed.start();
    await vi.waitFor(() => expect(feed.value().state).toBe("ready"));
    const read = feed.value().markRead!;
    expect(await read("foreign")).toBe(false);
    expect(feed.query.update).not.toHaveBeenCalled();
    feed.query.single.mockResolvedValueOnce({ error: { code: "42501" } });
    expect(await read(row.id)).toBe(false);
    expect(feed.value().rows[0].read_at).toBeNull();
    expect(await read(row.id)).toBe(true);
    expect(feed.query.eq.mock.calls.slice(-2)).toEqual([
      ["user_id", "customer"],
      ["id", row.id],
    ]);
    expect(feed.value().rows[0].read_at).toBeTruthy();
    stop();
  });

  it("leaves alerts off when the table is missing and readable when the channel fails", async () => {
    const missing = fakeClient();
    missing.query.returns.mockResolvedValueOnce({ error: { code: "42P01" } });
    const stop = missing.start();
    await vi.waitFor(() => expect(missing.value().state).toBe("off"));
    expect(missing.client.channel).not.toHaveBeenCalled();
    stop();
    const feed = fakeClient();
    const close = feed.start();
    await vi.waitFor(() => expect(feed.value().state).toBe("ready"));
    feed.status("SUBSCRIBED");
    feed.channel.on.mock.calls[1][2]({ extension: "postgres_changes", status: "error" });
    expect(feed.value().state).toBe("ready");
    feed.status("CHANNEL_ERROR");
    expect(feed.value().rows).toEqual([row]);
    expect(feed.value().state).toBe("ready");
    close();
  });

  it("does not request permission on arrival or show blocked browser alerts", () => {
    const requestPermission = vi.fn();
    const notification = Object.assign(vi.fn(), { permission: "default", requestPermission });
    vi.stubGlobal("Notification", notification);
    try {
      browserAlert(row);
      notification.permission = "denied";
      browserAlert(row);
      expect(notification).not.toHaveBeenCalled();
      notification.permission = "granted";
      browserAlert(row);
      expect(notification).toHaveBeenCalledExactlyOnceWith(row.title, {
        body: row.body,
        tag: row.id,
      });
      expect(requestPermission).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

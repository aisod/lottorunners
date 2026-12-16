import type { SupabaseClient } from "@supabase/supabase-js";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { SchedulerWarning, type SchedulerStatus } from "@/components/scheduler-warning";
import { MapsWarning, type MapsStatus } from "@/components/maps-warning";
import { mapsRequest } from "@/lib/google/maps-client";
import { getSupabaseClient } from "@/lib/supabase/client";

export const Route = createFileRoute("/admin/product-review")({ component: ProductReview });

type Entry = { id: string; kind: "account" | "refund"; detail: string; amount_nad: number | null };

function ProductReview() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [scheduler, setScheduler] = useState<SchedulerStatus>("loading");
  const [maps, setMaps] = useState<MapsStatus>("loading");
  const refresh = useCallback(async () => {
    const client = getSupabaseClient() as SupabaseClient | null;
    const result = await client?.rpc("admin_product_review");
    if (!result?.data) setStatus("Could not load operations review.");
    else setEntries(result.data);
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    const controller = new AbortController();
    void mapsRequest("status", {}, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result?.configured === true) setMaps("configured");
      else if (result?.configured === false) setMaps("missing");
      else setMaps("unknown");
    });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await getSupabaseClient()?.rpc("admin_product_scheduler_health");
        const value = result?.data?.[0]?.status;
        const valid = ["healthy", "missing", "waiting", "stale", "failed"];
        if (active)
          setScheduler(
            !result?.error && valid.includes(value) ? (value as SchedulerStatus) : "unknown",
          );
      } catch {
        if (active) setScheduler("unknown");
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function review(id: string) {
    setBusy(true);
    setStatus("");
    try {
      const client = getSupabaseClient() as SupabaseClient | null;
      const result = await client?.rpc("review_account_deletion", { p_id: id });
      if (!result || result.error) throw Error("Could not check the request.");
      setStatus(
        result.data ? "Request cleared for processing." : "Open activity still needs review.",
      );
      await refresh();
    } catch {
      setStatus("Could not check the request.");
    } finally {
      setBusy(false);
    }
  }

  async function recordRefund(id: string) {
    if (
      busy ||
      !window.confirm(
        "Have you independently confirmed this bus refund was paid? This only records the result; it does not send money.",
      )
    )
      return;
    setBusy(true);
    setStatus("");
    try {
      const client = getSupabaseClient() as SupabaseClient | null;
      const result = await client?.rpc("admin_record_confirmed_product_refund", {
        p_id: id,
        p_confirmed: true,
      });
      if (!result || result.error || !result.data) throw Error("Refund unavailable");
      await refresh();
      setStatus("Confirmed bus refund recorded.");
    } catch {
      setStatus("Could not record the refund. A verified bus refund obligation is required.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-bold">Operations review</h1>
      <SchedulerWarning status={scheduler} />
      <MapsWarning status={maps} />
      {status && <p role="status">{status}</p>}
      <Button type="button" variant="outline" onClick={() => void refresh()}>
        Refresh queue
      </Button>
      {!entries.length && <p>No requests in the queue.</p>}
      {entries.map((entry) => (
        <article key={entry.id} className="space-y-2 rounded-xl border bg-card p-4">
          <h2 className="font-semibold">
            {entry.kind === "refund" ? "Refund review" : "Account deletion"}
          </h2>
          <p>{entry.detail}</p>
          <p className="break-all text-sm">Reference {entry.id}</p>
          {entry.amount_nad !== null && <p>Order total N$ {Number(entry.amount_nad).toFixed(2)}</p>}
          {entry.kind === "account" && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void review(entry.id)}
            >
              Check open activity
            </Button>
          )}
          {entry.kind === "refund" && entry.detail.startsWith("bus: ") && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void recordRefund(entry.id)}
            >
              Record confirmed bus refund
            </Button>
          )}
        </article>
      ))}
    </main>
  );
}

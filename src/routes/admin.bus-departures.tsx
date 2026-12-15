import type { SupabaseClient } from "@supabase/supabase-js";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { getSupabaseClient } from "@/lib/supabase/client";

export const Route = createFileRoute("/admin/bus-departures")({ component: BusDepartures });

type Departure = {
  id: string;
  origin: string;
  destination: string;
  departure_at: string;
  fare_nad: number;
  seat_count: number;
  published: boolean;
};
const blank = { origin: "", destination: "", time: "", fare: "", seats: "", published: false };
const formatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Windhoek",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const fields = [
  { name: "origin", label: "Origin", type: "text" },
  { name: "destination", label: "Destination", type: "text" },
  { name: "time", label: "Departure time in Windhoek", type: "datetime-local" },
  { name: "fare", label: "Fare per seat in N$", type: "number" },
  { name: "seats", label: "Seat count", type: "number" },
] as const;

function BusDepartures() {
  const [rows, setRows] = useState<Departure[]>([]);
  const [draft, setDraft] = useState(blank);
  const [id, setId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const client = getSupabaseClient() as SupabaseClient | null;
    const result = await client
      ?.from("bus_departures")
      .select("*")
      .order("departure_at", { ascending: false })
      .limit(100);
    if (!result?.data) setError("Could not load bus departures.");
    else setRows(result.data);
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const client = getSupabaseClient() as SupabaseClient | null;
      const departureAt = new Date(draft.time + ":00+02:00");
      if (Number.isNaN(departureAt.getTime())) throw Error("Choose a departure time.");
      const result = await client?.rpc("admin_save_bus_departure", {
        p_id: id,
        p_origin: draft.origin,
        p_destination: draft.destination,
        p_departure_at: departureAt.toISOString(),
        p_fare_nad: Number(draft.fare),
        p_seat_count: Number(draft.seats),
        p_published: draft.published,
      });
      if (!result || result.error)
        throw Error("Could not save the departure. Check its fare, capacity and reservations.");
      setId(null);
      setDraft(blank);
      await refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the departure.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="space-y-5">
      <h1 className="text-2xl font-bold">Bus departures</h1>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <form
        className="space-y-4 rounded-xl border bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <h2 className="font-semibold">{id ? "Edit departure" : "New departure"}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map(({ name, label, type }) => (
            <label key={name} className="flex min-w-0 flex-col gap-1 text-sm font-medium">
              {label}
              <input
                className="min-w-0 rounded-md border bg-background p-2"
                type={type}
                required
                step={name === "fare" ? "0.01" : undefined}
                min={name === "fare" ? "0.01" : name === "seats" ? "1" : undefined}
                max={name === "seats" ? "500" : undefined}
                maxLength={type === "text" ? 160 : undefined}
                value={draft[name]}
                onChange={(event) => setDraft({ ...draft, [name]: event.target.value })}
              />
            </label>
          ))}
        </div>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={draft.published}
            onChange={(event) => setDraft({ ...draft, published: event.target.checked })}
          />
          Publish in the customer app
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            Save departure
          </Button>
          {id && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setId(null);
                setDraft(blank);
              }}
            >
              Cancel edit
            </Button>
          )}
        </div>
      </form>
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((row) => (
          <article key={row.id} className="space-y-2 rounded-xl border bg-card p-4">
            <h2 className="font-semibold">
              {row.origin} to {row.destination}
            </h2>
            <p>
              {formatter.format(new Date(row.departure_at))} ·{" "}
              {row.published ? "Published" : "Draft"}
            </p>
            <p>
              {row.seat_count} seats · N$ {Number(row.fare_nad).toFixed(2)} per seat
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setId(row.id);
                setDraft({
                  origin: row.origin,
                  destination: row.destination,
                  time: formatter.format(new Date(row.departure_at)).replace(" ", "T"),
                  fare: String(row.fare_nad),
                  seats: String(row.seat_count),
                  published: row.published,
                });
              }}
            >
              Edit departure
            </Button>
          </article>
        ))}
      </div>
    </main>
  );
}

import type { RealtimeChannel } from "@supabase/supabase-js";
import { ensureSupabaseAuthSession, resetSupabaseAuthCache } from "@/lib/auth/ensure-session";
import type { RunnerLiveLocation } from "../runner-location-types";
import { getSupabaseClient } from "./client";
import { isUnauthorizedSupabaseError, normalizeRunnerId } from "./session";

type RunnerLocationListener = () => void;

type RunnerLocationChannelEntry = {
  channel: RealtimeChannel;
  listeners: Set<RunnerLocationListener>;
};

/** One realtime channel per runner; multiple UI subscribers share it (avoids post-subscribe .on errors). */
const runnerLocationChannels = new Map<string, RunnerLocationChannelEntry>();

function realtimeEqFilter(column: string, value: string): string {
  const escaped = value.replace(/"/g, '\\"');
  return `${column}=eq."${escaped}"`;
}

type RunnerLocationRow = {
  runner_id: string;
  lat: number;
  lng: number;
  heading: number | null;
  updated_at: string;
  recorded_at: string | null;
};

function rowToLocation(row: RunnerLocationRow): RunnerLiveLocation {
  return {
    runnerId: row.runner_id,
    coord: { lat: row.lat, lng: row.lng },
    heading: row.heading ?? undefined,
    updatedAt: new Date(row.recorded_at ?? row.updated_at).getTime(),
  };
}

export async function fetchAllRunnerLocationsRemote(): Promise<RunnerLiveLocation[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("runner_locations")
    .select("runner_id, lat, lng, heading, updated_at, recorded_at")
    .order("updated_at", { ascending: false });

  if (error || !data) return [];
  return (data as RunnerLocationRow[]).map(rowToLocation);
}

export async function fetchRunnerLocationRemote(
  runnerId: string,
  jobId: string,
): Promise<RunnerLiveLocation | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("runner_locations")
    .select("runner_id, lat, lng, heading, updated_at, recorded_at")
    .eq("runner_id", normalizeRunnerId(runnerId))
    .eq("job_id", jobId)
    .maybeSingle();

  if (error || !data) return null;
  return rowToLocation(data as RunnerLocationRow);
}

export type UpsertRunnerLocationResult =
  | { ok: true }
  | { ok: false; unauthorized: boolean; message: string };

export async function upsertRunnerLocationRemote(
  runnerId: string,
  coord: { lat: number; lng: number },
  heading?: number,
  jobId?: string,
  accuracy?: number | null,
  recordedAt?: number,
): Promise<UpsertRunnerLocationResult> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, unauthorized: false, message: "Supabase client unavailable." };
  }

  const authed = await ensureSupabaseAuthSession();
  if (!authed) {
    return {
      ok: false,
      unauthorized: true,
      message: "Session expired. Please sign in again.",
    };
  }

  const { error } = await supabase.from("runner_locations").upsert(
    {
      runner_id: normalizeRunnerId(runnerId),
      job_id: jobId,
      lat: coord.lat,
      lng: coord.lng,
      heading: heading ?? null,
      accuracy: accuracy ?? null,
      recorded_at: new Date(recordedAt ?? Date.now()).toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "runner_id" },
  );

  if (error) {
    const unauthorized = isUnauthorizedSupabaseError(error);
    if (unauthorized) resetSupabaseAuthCache();
    return {
      ok: false,
      unauthorized,
      message: unauthorized
        ? "Your session expired or you are not signed in to the server. Sign out, then sign in again."
        : error.message || "Could not save your location to the server.",
    };
  }

  return { ok: true };
}

export function subscribeAllRunnerLocationsRemote(onChange: () => void): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) return () => undefined;

  const channel = supabase
    .channel("runner-locations-all")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "runner_locations" },
      () => onChange(),
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export function subscribeRunnerLocationRemote(
  runnerId: string,
  onChange: () => void,
): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) return () => undefined;

  const key = normalizeRunnerId(runnerId);
  let entry = runnerLocationChannels.get(key);

  if (!entry) {
    const listeners = new Set<RunnerLocationListener>();
    const channel = supabase
      .channel(`runner-location-${key}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "runner_locations",
          filter: realtimeEqFilter("runner_id", key),
        },
        () => {
          listeners.forEach((listener) => listener());
        },
      )
      .subscribe();

    entry = { channel, listeners };
    runnerLocationChannels.set(key, entry);
  }

  entry.listeners.add(onChange);

  return () => {
    const current = runnerLocationChannels.get(key);
    if (!current) return;
    current.listeners.delete(onChange);
    if (current.listeners.size === 0) {
      void supabase.removeChannel(current.channel);
      runnerLocationChannels.delete(key);
    }
  };
}

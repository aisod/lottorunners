import { explainPermission } from "./ui/feedback/PermissionHost";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import * as Location from "expo-location";
import { db } from "./supabase";

async function locationPermission() {
  const existing = await Location.getForegroundPermissionsAsync();
  if (existing.granted) return true;
  if (!existing.canAskAgain) { await explainPermission("location", true); return false; }
  if (!await explainPermission("location")) return false;
  const result = await Location.requestForegroundPermissionsAsync();
  if (!result.granted) await explainPermission("location", true);
  return result.granted;
}
export { locationPermission };
export async function currentPickup() {
  let permission: boolean;
  try {
    permission = await locationPermission();
  } catch {
    throw new Error("Could not find your location. Check location settings or choose a saved place.");
  }
  if (!permission)
    throw Error("Location permission is off. Choose your pickup on the map.");
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const { coords } = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Location timeout")), 15000);
      }),
    ]);
    return { label: "Current location", point: { lat: coords.latitude, lng: coords.longitude } };
  } catch {
    throw new Error("Could not find your location. Check location settings or choose a saved place.");
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

export function useRunnerLocation(runner: string | null, jobId?: string) {
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const client = db;
    if (!client || !runner || !jobId) {
      setMessage("");
      return;
    }
    const runnerId = runner;
    let revision = 0;
    let watch: Location.LocationSubscription | undefined;
    let lastSent = 0;
    let writing = false;
    function stop() {
      revision++;
      watch?.remove();
      watch = undefined;
    }
    async function start() {
      stop();
      const ticket = revision;
      const active = () => revision === ticket && AppState.currentState === "active";
      if (!active()) return;
      try {
        const permission = await locationPermission();
        if (!active()) return;
        if (!permission) {
          setMessage("Location permission is off. You can still update job status.");
          return;
        }
        setMessage("Waiting for your location…");
        const subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 10, timeInterval: 15000 },
          async ({ coords, timestamp }) => {
            if (!active() || writing || Date.now() - lastSent < 15000) return;
            writing = true;
            lastSent = Date.now();
            try {
              const result = await client!.from("runner_locations").upsert(
                {
                  runner_id: runnerId,
                  job_id: jobId,
                  lat: coords.latitude,
                  lng: coords.longitude,
                  accuracy: coords.accuracy,
                  recorded_at: new Date(timestamp).toISOString(),
                  updated_at: new Date().toISOString(),
                },
                { onConflict: "runner_id" },
              );
              if (active())
                setMessage(
                  result.error
                    ? "Could not share your location."
                    : "Sharing your location during this job.",
                );
            } catch {
              if (active()) setMessage("Could not share your location.");
            } finally {
              writing = false;
            }
          },
          () => {
            if (active()) setMessage("Could not get your location.");
          },
        );
        if (active()) watch = subscription;
        else subscription.remove();
      } catch {
        if (active()) setMessage("Could not get your location.");
      }
    }
    void start();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void start();
      else stop();
    });
    return () => {
      stop();
      listener.remove();
    };
  }, [runner, jobId, attempt]);
  return { message, retry: () => setAttempt((n) => n + 1) };
}

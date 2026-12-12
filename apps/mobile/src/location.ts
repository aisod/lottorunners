import { useEffect, useState } from "react";
import { AppState } from "react-native";
import * as Location from "expo-location";
import { db } from "./supabase";

export async function currentPickup() {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted)
    throw Error("Location permission is off. Choose your pickup on the map.");
  const { coords } = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
  return { label: "Current location", point: { lat: coords.latitude, lng: coords.longitude } };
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
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!active()) return;
        if (!permission.granted) {
          setMessage("Location permission is off. You can still update job status.");
          return;
        }
        setMessage("Waiting for your location…");
        const subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 10, timeInterval: 15000 },
          async ({ coords }) => {
            if (!active() || writing || Date.now() - lastSent < 15000) return;
            writing = true;
            lastSent = Date.now();
            try {
              const result = await client!.from("runner_locations").upsert(
                {
                  runner_id: runnerId,
                  lat: coords.latitude,
                  lng: coords.longitude,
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

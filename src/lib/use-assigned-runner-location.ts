import { useEffect, useState } from "react";
import {
  formatLocationFreshness,
  isLocationFresh,
  runnerLocationToMapRunner,
  subscribeRunnerLocation,
} from "./runner-location-service";
import type { MarketplaceJob } from "./jobs-types";
import type { Runner } from "./types";
import { fetchEffectivePolicy } from "./supabase/platform-policy-remote";

export function useAssignedRunnerLocation(job: MarketplaceJob | null): {
  runner: Runner | null;
  freshnessLabel: string | null;
  waitingForGps: boolean;
} {
  const runnerEmail = job?.runnerEmail ?? job?.runnerId ?? null;
  const [runner, setRunner] = useState<Runner | null>(null);
  const [freshnessLabel, setFreshnessLabel] = useState<string | null>(null);
  const [waitingForGps, setWaitingForGps] = useState(false);

  useEffect(() => {
    if (!runnerEmail || !job) {
      setRunner(null);
      setFreshnessLabel(null);
      setWaitingForGps(false);
      return;
    }

    const activeJob = job;
    const hasAssignedRunner = ["accepted", "en_route", "arrived", "in_progress"].includes(
      activeJob.status,
    );

    if (!hasAssignedRunner) {
      setRunner(null);
      setFreshnessLabel(null);
      setWaitingForGps(false);
      return;
    }

    setRunner(null);
    setFreshnessLabel(null);
    setWaitingForGps(true);
    let freshnessSeconds = 60;
    let active = true;
    void fetchEffectivePolicy().then((result) => {
      if (!active || !result.ok) return;
      const seconds = result.data?.values?.locationFreshnessSeconds;
      if (
        typeof seconds === "number" &&
        Number.isInteger(seconds) &&
        seconds >= 15 &&
        seconds <= 300
      )
        freshnessSeconds = seconds;
    });

    const unsubscribe = subscribeRunnerLocation(runnerEmail, activeJob.id, (loc) => {
      if (!loc) {
        setRunner(null);
        setFreshnessLabel(null);
        setWaitingForGps(true);
        return;
      }

      setRunner(
        runnerLocationToMapRunner(loc, {
          name: activeJob.runnerName ?? "Your runner",
          vehicle: activeJob.serviceType,
        }),
      );
      const fresh = isLocationFresh(loc.updatedAt, freshnessSeconds * 1000);
      setFreshnessLabel(fresh ? formatLocationFreshness(loc.updatedAt) : "Location signal stale");
      setWaitingForGps(!fresh);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [runnerEmail, job, job?.runnerName, job?.serviceType, job?.status]);

  return { runner, freshnessLabel, waitingForGps };
}

import { useEffect } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Body } from "../../src/ui";
import { useCustomerJob } from "../../src/customer-job";
export default function LiveJobTracking() {
  const s = useStore();
  const job = useCustomerJob();
  useEffect(() => {
    if (!job || job.status === "cancelled") {
      router.replace("/");
      return;
    }
    const pathname =
      job.status === "completed"
        ? "/customer/rate-runner"
        : job.status === "pending"
          ? "/customer/matching-runner"
          : "/customer/tracking-runner";
    const timer = setTimeout(
      () => router.replace({ pathname, params: { id: job.id } }),
      job.status === "pending" || job.status === "completed" ? 0 : 1200,
    );
    return () => clearTimeout(timer);
  }, [job]);
  return (
    <Page title="Live job tracking">
      <Body>{job ? s.statusLabels[job.status] : "Syncing your request…"}</Body>
      {job && job.status !== "pending" && (
        <Body>Runner: {job.runnerName ?? job.runner ?? "Assigned runner"}</Body>
      )}
    </Page>
  );
}

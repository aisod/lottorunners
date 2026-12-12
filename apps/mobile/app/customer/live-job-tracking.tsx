import { Redirect } from "expo-router";
import { useCustomerJob } from "../../src/customer-job";

export default function LiveJobTracking() {
  const job = useCustomerJob();
  if (!job || job.status === "cancelled") return <Redirect href="/activity" />;

  if (job.status === "completed")
    return <Redirect href={{ pathname: "/customer/rate-runner", params: { id: job.id } }} />;

  if (job.status === "pending") {
    const scheduled = job.scheduledAt != null && job.scheduledAt > Date.now();
    return (
      <Redirect
        href={{
          pathname: scheduled ? "/customer/scheduled-booking" : "/customer/matching-runner",
          params: { id: job.id },
        }}
      />
    );
  }

  return <Redirect href={{ pathname: "/customer/tracking-runner", params: { id: job.id } }} />;
}

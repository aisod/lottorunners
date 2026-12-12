import { useState, useEffect } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { useStore } from "../../src/store";
import { Page, ErrorText } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
export default function IncomingJob() {
  const s = useStore();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const job = id ? s.pendingJobs.find((j) => j.id === id) : s.pendingJobs[0];
  const [accepting, setAccepting] = useState(false);
  const [seconds, setSeconds] = useState(60);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!job || accepting) return;
    if (!seconds) {
      s.passJob(job.id);
      router.replace("/runner/dashboard");
      return;
    }
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds, job?.id, accepting]);
  if (!job || !s.online || s.approval !== "approved")
    return (
      <Page title="Incoming job alert">
        <Body>This job is no longer available.</Body>
        <Button label="Back to dashboard" onPress={() => router.replace("/runner/dashboard")} />
      </Page>
    );
  return (
    <Page title="Incoming job alert">
      <Title>{s.services[job.service].label}</Title>
      <Body>Review the request and accept or decline before the timer ends.</Body>
      <Card>
        <Body>Customer · {job.customer ?? "Test Customer"}</Body>
        <Title>{seconds}s</Title>
        <Body>Estimated pay · N$ {job.fareNad.toFixed(2)}</Body>
        <Body>Pickup ETA · {job.etaMin ?? 3} min (mock estimate)</Body>
        <Body>Pickup · {job.from}</Body>
        <Body>Drop-off · {job.dropoffs?.join(" → ") ?? job.to}</Body>
        <Body>
          Task summary ·{" "}
          {(job.service === "errand"
            ? job.details?.task
            : job.service === "delivery"
              ? job.details?.instructions
              : job.service === "truck"
                ? job.details?.movingNotes
                : undefined) ||
            job.stopNotes?.filter(Boolean).join(" · ") ||
            job.variant ||
            s.services[job.service].label}
        </Body>
      </Card>
      <ErrorText message={error} />
      <Button
        label="Pass"
        onPress={() => {
          s.passJob(job.id);
          router.replace("/runner/dashboard");
        }}
      />
      <Button
        disabled={accepting}
        label={accepting ? "Accepting…" : "Accept job"}
        onPress={async () => {
          if (
            s.jobs.some(
              (j) =>
                j.runner === s.user.email && j.status !== "completed" && j.status !== "cancelled",
            )
          )
            return setError("Complete your active job first.");
          setAccepting(true);
          if (!(await s.advanceJob(job.id, "pending"))) {
            setAccepting(false);
            return;
          }
          router.replace({ pathname: "/runner/active-job", params: { id: job.id } });
        }}
      />
    </Page>
  );
}

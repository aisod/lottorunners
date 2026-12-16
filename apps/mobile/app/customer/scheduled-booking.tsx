import { router, useLocalSearchParams } from "expo-router";
import { CancelBooking } from "../../src/components/CancelBooking";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
export default function ScheduledBooking() {
  const s = useStore();
  const { id } = useLocalSearchParams<{ id: string }>();
  const job = s.jobs.find((j) => j.id === id && j.customer === s.user.email && !j.batch);
  return (
    <Page title={job?.scheduledAt ? "Scheduled" : "Schedule"}>
      {job?.scheduledAt ? (
        <Card>
          <Title>{job.status === "pending" ? "Request saved" : s.statusLabels[job.status]}</Title>
          <Body>
            {job.from} → {job.to}
          </Body>
          <Body>Service time · {new Date(job.scheduledAt).toLocaleString()}</Body>
          <Body>Estimated fare · N$ {job.fareNad.toFixed(2)}</Body>
          <Body muted selectable>
            Booking reference {job.id}
          </Body>
          {job.status === "pending" && <CancelBooking id={job.id} destination={job.to} />}
          <Button label="Activity" onPress={() => router.replace("/activity")} />
        </Card>
      ) : (
        <Body>Missing or invalid booking time.</Body>
      )}
      <Button label="Back to map" onPress={() => router.replace("/")} />
    </Page>
  );
}

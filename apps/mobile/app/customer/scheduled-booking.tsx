import { router, useLocalSearchParams } from "expo-router";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
export default function ScheduledBooking() {
  const s = useStore();
  const { id } = useLocalSearchParams<{ id: string }>();
  const job = s.jobs.find((j) => j.id === id);
  return (
    <Page title={job?.scheduledAt ? "Scheduled" : "Schedule"}>
      {job?.scheduledAt ? (
        <Card>
          <Title>Request saved</Title>
          <Body>
            Your job is booked for the time below. We start matching you with a runner closer to
            that window.
          </Body>
          <Body>Service time · {new Date(job.scheduledAt).toLocaleString()}</Body>
          <Body>Ref: {job.id}</Body>
          <Button label="Activity" onPress={() => router.replace("/activity")} />
        </Card>
      ) : (
        <Body>Missing or invalid booking time.</Body>
      )}
      <Button label="Back to map" onPress={() => router.replace("/")} />
    </Page>
  );
}

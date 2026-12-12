import { router, useLocalSearchParams } from "expo-router";
import { Alert } from "react-native";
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
          <Body>Ref: {job.id}</Body>
          {job.status === "pending" && (
            <Button
              variant="secondary"
              label="Cancel scheduled booking"
              onPress={() =>
                Alert.alert("Cancel this booking?", new Date(job.scheduledAt!).toLocaleString(), [
                  { text: "Keep booking", style: "cancel" },
                  {
                    text: "Cancel booking",
                    style: "destructive",
                    onPress: () => {
                      void s.cancelJob(job.id);
                    },
                  },
                ])
              }
            />
          )}
          <Button label="Activity" onPress={() => router.replace("/activity")} />
        </Card>
      ) : (
        <Body>Missing or invalid booking time.</Body>
      )}
      <Button label="Back to map" onPress={() => router.replace("/")} />
    </Page>
  );
}

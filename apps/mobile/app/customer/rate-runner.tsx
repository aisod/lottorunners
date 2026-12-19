import { StatusPill, Sheet, Avatar, Title } from "../../src/ui";
import { Map } from "../../src/components/Map";
import { colors } from "../../src/ui/theme";
import { useState } from "react";
import { router, Redirect } from "expo-router";
import { useStore } from "../../src/store";
import { ErrorText, Page, useAction } from "../../src/ui/Forms";
import { Button, Body } from "../../src/ui";
import { useCustomerJob } from "../../src/customer-job";
import { Pressable, Text, View } from "react-native";
export default function RateRunner() {
  const s = useStore();
  const job = useCustomerJob();
  const [rating, setRating] = useState(job?.rating ?? 0);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction(async () => {
    if (!job || !rating) return;
    if (!(await s.rateJob(job.id, rating)))
      throw new Error("Could not save your rating. Try again.");
    setSaved(true);
  }, "Could not save your rating.");
  if (saved)
    return (
      <Page title="Thank you">
        <Body>Your rating has been saved.</Body>
        <Button label="Back to bookings" onPress={() => router.replace("/activity")} />
      </Page>
    );
  if (!job || job.status !== "completed" || job.rating) return <Redirect href="/activity" />;
  return (
    <Page title="Rate your runner">
      <Map
        center={job.stops?.pickup?.point ?? s.home.point}
        destination={job.stops?.destination?.point}
        runners={[]}
      />
      <Sheet>
        <StatusPill status={job.status} />
        <Avatar name={job.runnerName || "Runner"} />
        <Title>{job.runnerName || "Your runner"}</Title>
        <Body>Fare ? N$ {job.fareNad.toFixed(2)}</Body>
        <Body>Route ? {job.from} ? {job.dropoffs?.join(" ? ") ?? job.to}</Body>
        <Body>How was your experience?</Body>
        <View style={{ flexDirection: "row" }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityState={{ selected: n === rating }}
              disabled={busy}
              accessibilityLabel={n + " stars"}
              style={{ flex: 1, paddingVertical: 10 }}
              onPress={() => setRating(n)}
            >
              <Text style={{ fontSize: 32, color: colors.primary }}>{n <= rating ? "★" : "☆"}</Text>
            </Pressable>
          ))}
        </View>
        <Button
          label={busy ? "Saving rating…" : "Submit rating"}
          disabled={!rating || busy}
          onPress={run}
        />
        <ErrorText message={error} />
        <Button
          label="Back to bookings"
          variant="subtle"
          disabled={busy}
          onPress={() => router.replace("/activity")}
        />
      </Sheet>
    </Page>
  );
}

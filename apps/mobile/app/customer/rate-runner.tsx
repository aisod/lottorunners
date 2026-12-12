import { useState } from "react";
import { router, Redirect } from "expo-router";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Button, Body } from "../../src/ui";
import { useCustomerJob } from "../../src/customer-job";
import { Pressable, Text, View } from "react-native";
export default function RateRunner() {
  const s = useStore();
  const job = useCustomerJob();
  const [rating, setRating] = useState(job?.rating ?? 5);
  if (!job || job.status !== "completed") return <Redirect href="/" />;
  return (
    <Page title="Rate your runner">
      <Body>How was your experience?</Body>
      <View style={{ flexDirection: "row" }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityState={{ selected: n === rating }}
            accessibilityLabel={n + " stars"}
            style={{ flex: 1, paddingVertical: 10 }}
            onPress={() => setRating(n)}
          >
            <Text style={{ fontSize: 32, color: "#a76800" }}>{n <= rating ? "★" : "☆"}</Text>
          </Pressable>
        ))}
      </View>
      <Button
        label="Submit rating"
        onPress={async () => {
          if (!(await s.rateJob(job.id, rating))) return;
          router.replace("/");
        }}
      />
    </Page>
  );
}

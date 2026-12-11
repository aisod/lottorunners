import { useState } from "react";
import { Redirect } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice } from "../../src/ui/Forms";
import { Button, Title, Body } from "../../src/ui";
import { useCustomerJob } from "../../src/customer-job";
import { ActivityIndicator } from "react-native";
export default function MatchingRunner() {
  const s = useStore();
  const job = useCustomerJob();
  const [beep, setBeep] = useState(false);
  if (!job || job.status === "cancelled") return <Redirect href="/" />;
  if (job.status !== "pending")
    return <Redirect href={{ pathname: "/customer/live-job-tracking", params: { id: job.id } }} />;
  return (
    <Page title="Finding your runner">
      <ActivityIndicator />
      <Title>{s.statusLabels[job.status]}</Title>
      <Body>Scanning Windhoek for nearby runners…</Body>
      <Body>Your request is live for approved runners.</Body>
      <Choice
        label="Searching"
        detail={beep ? "Beep! Your runner is on the way" : "Active"}
        onPress={() => setBeep(!beep)}
      />
      <Button label="Cancel request" onPress={() => s.cancelJob(job.id)} />
    </Page>
  );
}

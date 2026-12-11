import { useState } from "react";
import { Redirect } from "expo-router";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { useCustomerJob } from "../../src/customer-job";
import { Map } from "../../src/components/Map";
export default function TrackingRunner() {
  const s = useStore();
  const job = useCustomerJob();
  const [notice, setNotice] = useState("");
  if (!job || job.status === "cancelled") return <Redirect href="/" />;
  if (job.status === "completed")
    return <Redirect href={{ pathname: "/customer/rate-runner", params: { id: job.id } }} />;
  if (job.status === "pending")
    return <Redirect href={{ pathname: "/customer/matching-runner", params: { id: job.id } }} />;
  return (
    <Page title="Lotto Runners">
      <Title>{s.statusLabels[job.status]}</Title>
      <Body>Task #{job.id}</Body>
      <Map
        center={job.stops?.pickup?.point ?? s.home.point}
        runners={[s.nearbyRunners[0]]}
        destination={job.stops?.destination?.point}
      />
      <Body muted>Live GPS placeholder · Showing mock runner location.</Body>
      <Card>
        <Body>Estimated arrival · {job.etaMin == null ? "—" : job.etaMin + " min"}</Body>
        <Body>Distance · {job.distanceKm == null ? "—" : job.distanceKm.toFixed(1) + " km"}</Body>
        <Title>{s.nearbyRunners[0].name}</Title>
        <Body>Lotto Runner • assigned</Body>
        {["Message runner", "Call runner"].map((label) => (
          <Button
            key={label}
            label={label}
            onPress={() => setNotice(label + " placeholder · Contact is unavailable in the mock.")}
          />
        ))}
      </Card>
      <Card>
        <Title>Assigned task</Title>
        <Body>{s.services[job.service].label}</Body>
        <Body>Pickup · {job.from}</Body>
        <Body>Destination · {job.to}</Body>
      </Card>
      <Body>Waiting for the runner to complete the job</Body>
      <Body>You can rate your runner after they mark the service complete.</Body>
      <Button
        label="Share tracking link with family"
        onPress={() => setNotice("Sharing placeholder · This mock has no public tracking link.")}
      />
      <Body>{notice}</Body>
    </Page>
  );
}

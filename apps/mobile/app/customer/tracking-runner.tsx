import { LoadState } from "../../src/ui/LoadState";
import { StatusPill, Sheet, Avatar } from "../../src/ui";
import { useState } from "react";
import { Linking, Share } from "react-native";
import * as ExpoLinking from "expo-linking";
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
      <StatusPill status={job.status} />
      <Body>Task #{job.id}</Body>
      <Map
        center={job.stops?.pickup?.point ?? s.home.point}
        runners={s.locationFor(job.runner)}
        destination={job.stops?.destination?.point}
      />
      <Sheet>
        <LoadState state={s.locationState} />
        <Body muted>
          {s.account.configured
            ? s.locationFor(job.runner).length
              ? "Last reported runner location"
              : "Runner location unavailable."
            : "Demo runner location."}
        </Body>
        <Avatar name={job.runnerName ?? "Runner"} />
        <Body>Estimated arrival · {job.etaMin == null ? "—" : job.etaMin + " min"}</Body>
        <Body>Distance · {job.distanceKm == null ? "—" : job.distanceKm.toFixed(1) + " km"}</Body>
        <Title>{job.runnerName ?? job.runner ?? "Assigned runner"}</Title>
        <Body>Plate · {job.vehiclePlate || "Unavailable"}</Body>
        {["Message runner", "Call runner"].map((label) => (
          <Button
            key={label}
            label={label}
            disabled={!job.runnerPhone}
            onPress={() =>
              Linking.openURL((label === "Call runner" ? "tel:" : "sms:") + job.runnerPhone).catch(
                () => setNotice("Contact app unavailable."),
              )
            }
          />
        ))}
        <Button
          label="SOS · open dialer"
          variant="danger"
          onPress={() =>
            Linking.openURL("tel:").catch(() => setNotice("Open your phone’s emergency dialer."))
          }
        />
      </Sheet>
      <Card>
        <Title>Assigned task</Title>
        <Body>{s.services[job.service].label}</Body>
        <Body>Pickup · {job.from}</Body>
        <Body>Destination · {job.to}</Body>
      </Card>
      <Body>Waiting for the runner to complete the job</Body>
      <Body>You can rate your runner after they mark the service complete.</Body>
      <Button
        label="Share tracking link"
        onPress={() =>
          Share.share({
            message: ExpoLinking.createURL("/customer/live-job-tracking", {
              queryParams: { id: job.id },
            }),
          }).catch(() => setNotice("Sharing unavailable."))
        }
      />
      <Body>{notice}</Body>
    </Page>
  );
}

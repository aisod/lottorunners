import { LoadState } from "../../src/ui/LoadState";
import { StatusPill, Sheet, Avatar } from "../../src/ui";
import { useState } from "react";
import { CancelBooking } from "../../src/components/CancelBooking";
import { JobCall } from "../../src/components/JobCall";
import { Alert, Share } from "react-native";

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
  const markers = s.locationFor(job.runner, job.acceptedAt ?? job.createdAt);
  const shareTrip = () =>
    Share.share({
      message: [
        s.services[job.service].label,
        job.from + " → " + job.to,
        s.statusLabels[job.status],
        "Booking " + job.id,
      ].join("\n"),
    }).catch(() => setNotice("Could not open sharing."));
  return (
    <Page title="Track your booking">
      <StatusPill status={job.status} />
      <Body muted selectable>
        Booking reference {job.id}
      </Body>
      <Map
        center={job.stops?.pickup?.point ?? s.home.point}
        focus={markers[0]?.point}
        runners={markers}
        destination={job.stops?.destination?.point}
      />
      <Sheet>
        <LoadState state={s.locationState} />
        <Body muted>
          {s.account.configured
            ? markers.length
              ? "Last reported runner location"
              : "Runner location unavailable."
            : "Demo runner location."}
        </Body>
        <Avatar name={job.runnerName ?? "Runner"} />
        <Body>Estimated arrival · {job.etaMin == null ? "—" : job.etaMin + " min"}</Body>
        <Body>Distance · {job.distanceKm == null ? "—" : job.distanceKm.toFixed(1) + " km"}</Body>
        <Title>{job.runnerName ?? job.runner ?? "Assigned runner"}</Title>
        <Body>Plate · {job.vehiclePlate || "Unavailable"}</Body>
        <JobCall job={job} />
        {job.status === "accepted" && <CancelBooking id={job.id} destination={job.to} />}
        <Button
          label="SOS · emergency help"
          variant="danger"
          onPress={() =>
            Alert.alert(
              "Emergency help",
              "Use your phone’s emergency dialer. Your pickup is " +
                job.from +
                ". Emergency dispatch from Lotto Runners is not available yet.",
              [
                { text: "Close", style: "cancel" },
                { text: "Share trip details", onPress: shareTrip },
              ],
            )
          }
        />
      </Sheet>
      <Card>
        <Title>{s.services[job.service].label}</Title>
        <Body>Pickup · {job.from}</Body>
        <Body>Destination · {job.to}</Body>
      </Card>
      <Body>You can rate your runner after they mark the service complete.</Body>
      <Button label="Share trip details" onPress={shareTrip} />
      <Body>{notice}</Body>
    </Page>
  );
}

import { usePrompt } from "../../src/ui/feedback/Prompt";
import { LoadState } from "../../src/ui/LoadState";
import { StatusPill, Sheet, Avatar } from "../../src/ui";
import { useEffect, useState } from "react";
import { CancelBooking } from "../../src/components/CancelBooking";
import { JobCall } from "../../src/components/JobCall";
import { Linking, Share } from "react-native";

import { Redirect } from "expo-router";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { useCustomerJob } from "../../src/customer-job";
import { Map } from "../../src/components/Map";
export default function TrackingRunner() {
  const { prompt, promptView } = usePrompt();
  const s = useStore();
  const job = useCustomerJob();
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!job || job.status === "cancelled") return <Redirect href="/" />;
  if (job.status === "completed")
    return <Redirect href={{ pathname: "/customer/rate-runner", params: { id: job.id } }} />;
  if (job.status === "pending")
    return <Redirect href={{ pathname: "/customer/matching-runner", params: { id: job.id } }} />;
  const markers = s.locationFor(job.id, job.runner, job.acceptedAt ?? job.createdAt);
  const age = markers[0] ? Math.max(0, Math.floor((now - markers[0].updatedAt) / 1000)) : null;
  const shareTrip = () =>
    Share.share({
      message: [
        s.services[job.service].label,
        job.from + " → " + job.to,
        s.statusLabels[job.status],
        "Booking " + job.id,
        "Runner: " + (job.runnerName ?? "Unavailable"),
        "Vehicle plate: " + (job.vehiclePlate || "Unavailable"),
      ].join("\n"),
    }).catch(() => setNotice("Could not open sharing."));
  return (
    <Page title="Track your booking">
      {promptView}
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
            ? age === null
              ? "Runner location unavailable."
              : age >= s.locationFreshnessSeconds
                ? "Runner location is stale."
                : "Last seen " + age + "s ago"
            : "Demo runner location."}
        </Body>
        <Avatar name={job.runnerName ?? "Runner"} />
        <Body>Estimated arrival · {job.etaMin == null ? "—" : job.etaMin + " min"}</Body>
        <Body>Distance · {job.distanceKm == null ? "—" : job.distanceKm.toFixed(1) + " km"}</Body>
        <Title>{job.runnerName ?? job.runner ?? "Assigned runner"}</Title>
        <Body>Plate · {job.vehiclePlate || "Unavailable"}</Body>
        <JobCall job={job} />
        {["accepted", "en_route", "arrived"].includes(job.status) && <CancelBooking id={job.id} destination={job.to} />}
        <Button
          label="SOS · emergency help"
          variant="danger"
          onPress={() =>
            prompt("Emergency help", undefined, [
              { text: "Call police 10111", onPress: () => { void Linking.openURL("tel:10111").catch(() => setNotice("Could not open the phone app.")); } },
              ...(/^\+?\d{6,15}$/.test((job.runnerPhone ?? "").replace(/[\s().-]/g, "")) ? [{ text: "Call runner", onPress: () => { void Linking.openURL("tel:" + (job.runnerPhone ?? "").replace(/[\s().-]/g, "")).catch(() => setNotice("Could not open the phone app.")); } }] : []),
              { text: "Share trip details", onPress: shareTrip },
              { text: "Close", style: "cancel" },
            ])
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

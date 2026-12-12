import { LoadState } from "../../src/ui/LoadState";
import { StatusPill } from "../../src/ui";
import { useState } from "react";
import { Linking } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { Map } from "../../src/components/Map";
export default function ActiveJob() {
  const s = useStore();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const job = s.jobs.find(
    (j) =>
      j.runner === s.user.email &&
      (id ? j.id === id : j.status !== "completed" && j.status !== "cancelled"),
  );
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState(false);
  if (!job || job.status === "completed" || job.status === "cancelled")
    return (
      <Page title="Active job">
        <Body>{job ? s.statusLabels[job.status] : "No active job."}</Body>
        <Button label="Back to dashboard" onPress={() => router.replace("/runner/dashboard")} />
      </Page>
    );
  const stop = (job.stopIndex ?? 0) + 1;
  const total = job.dropoffs?.length ?? 1;
  const drop = job.dropoffs?.[stop - 1] ?? job.to;
  const action =
    job.status === "accepted"
      ? "Head to pickup"
      : job.status === "en_route"
        ? "Mark arrived"
        : job.status === "arrived"
          ? "Start task"
          : stop < total
            ? "Complete stop " + stop + " of " + total
            : "Complete job";
  return (
    <Page title="Active job">
      <Body muted>
        Step {["accepted", "en_route", "arrived", "in_progress"].indexOf(job.status) + 1} of 4
      </Body>
      <StatusPill status={job.status} />
      <Map
        center={
          (preview
            ? (job.routeStops?.[stop - 1]?.point ?? job.stops?.destination?.point)
            : job.stops?.pickup?.point) ?? s.home.point
        }
        runners={s.locationFor(job.runner)}
      />
      <LoadState state={s.locationState} />
      <Body muted>Device GPS unavailable · Dispatch route</Body>
      <Choice
        label={preview ? "Return to pickup" : "Preview destination"}
        detail={preview ? drop : job.from}
        onPress={() => setPreview(!preview)}
      />
      <Card>
        <Title>{job.customer ?? "Customer"}</Title>
        <Body>Order #{job.id}</Body>
        <Body>Task · {s.services[job.service].label}</Body>
        <Body>
          Stop {stop} of {total} · {drop}
        </Body>
        {!!job.stopNotes?.[stop - 1] && <Body>{job.stopNotes[stop - 1]}</Body>}
      </Card>
      {["Chat", "Call"].map((label) => (
        <Choice
          key={label}
          label={label}
          detail={job.customerPhone ?? "Customer phone unavailable"}
          onPress={() => {
            if (!job.customerPhone) return setNotice("Customer phone unavailable.");
            Linking.openURL((label === "Call" ? "tel:" : "sms:") + job.customerPhone).catch(() =>
              setNotice("Contact app unavailable."),
            );
          }}
        />
      ))}
      {job.status === "in_progress" && (
        <Choice
          label="Add proof photo"
          detail="Upload placeholder"
          onPress={() => setNotice("Camera and proof uploads are unavailable.")}
        />
      )}
      <Body>{notice}</Body>
      <Button label={action} onPress={() => s.advanceJob(job.id, job.status)} />
    </Page>
  );
}

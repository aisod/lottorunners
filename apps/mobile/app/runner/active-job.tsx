import { ConfirmSheet } from "../../src/ui/feedback/Sheets";
import { usePrompt } from "../../src/ui/feedback/Prompt";
import { LoadState } from "../../src/ui/LoadState";
import { StatusPill } from "../../src/ui";
import { useState } from "react";
import { Linking } from "react-native";
import { JobCall } from "../../src/components/JobCall";
import { PhotoPreview } from "../../src/components/PrivatePhoto";
import { router, useLocalSearchParams } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, ErrorText, useAction, Field } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { Map } from "../../src/components/Map";
export default function ActiveJob() {
  const { prompt, promptView } = usePrompt();
  const s = useStore();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const job = s.jobs.find(
    (j) =>
      j.runner === s.user.email &&
      (id ? j.id === id : j.status !== "completed" && j.status !== "cancelled"),
  );
  const [releaseVisible, setReleaseVisible] = useState(false);
  const [reason, setReason] = useState("");
  const release = useAction(async () => { if (!reason.trim()) throw new Error("invalid_transition"); if (job) { await s.releaseJob(job.id, reason); setReleaseVisible(false); router.dismissTo("/"); } }, "Could not release job.");
  const [preview, setPreview] = useState(false);
  const actionState = useAction(async () => {
    if (!job || !(await s.advanceJob(job.id, job.status)))
      throw new Error("Job could not be updated. Check its status and try again.");
  }, "Could not update job.");
  if (!job || job.status === "completed" || job.status === "cancelled")
    return (
      <Page title="Active job">
        <Body>{job ? s.statusLabels[job.status] : "No active job."}</Body>
        <Button label="Back to dashboard" onPress={() => router.dismissTo("/")} />
      </Page>
    );
  const stop = (job.stopIndex ?? 0) + 1;
  const total = job.dropoffs?.length ?? 1;
  const drop = job.dropoffs?.[stop - 1] ?? job.to;
  const delivering = job.status === "in_progress" || stop > 1;
  const target = delivering
    ? (job.routeStops?.[stop - 1]?.point ?? job.stops?.destination?.point)
    : job.stops?.pickup?.point;
  const destination = target ? target.lat + "," + target.lng : delivering ? drop : job.from;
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
      {promptView}
      <ConfirmSheet visible={releaseVisible} title="Release job?" body="Give a reason for releasing this job." onClose={() => setReleaseVisible(false)} primary={{ label: release.busy ? "Releasing?" : "Release job", destructive: true, onPress: () => { if (!release.busy) void release.run(); } }} secondary={{ label: "Keep job", onPress: () => setReleaseVisible(false) }}><Field label="Reason" value={reason} onChangeText={setReason} /><ErrorText message={release.error} /></ConfirmSheet>
      <Body muted>
        Step {["accepted", "en_route", "arrived", "in_progress"].indexOf(job.status) + 1} of 4
      </Body>
      <StatusPill status={job.status} />
      <Button
        variant="secondary"
        label="Navigate"
        disabled={!destination}
        onPress={() => {
          const url =
            "https://www.google.com/maps/dir/?api=1&destination=" +
            encodeURIComponent(destination) +
            "&travelmode=driving";
          void Linking.openURL(url).catch(() => prompt("Could not open Google Maps."));
        }}
      />
      <Map
        center={
          (preview
            ? (job.routeStops?.[stop - 1]?.point ?? job.stops?.destination?.point)
            : job.stops?.pickup?.point) ?? s.home.point
        }
        runners={s.locationFor(job.id, job.runner, job.acceptedAt ?? job.createdAt)}
      />
      <LoadState state={s.locationState} />
      <Body muted>
        {s.publishing.message || "Location sharing requires a signed-in runner and an active job."}
      </Body>
      {s.publishing.message &&
      !s.publishing.message.startsWith("Sharing") &&
      !s.publishing.message.startsWith("Waiting") ? (
        <Button variant="secondary" label="Retry location" onPress={s.publishing.retry} />
      ) : null}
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
        {!!job.details?.instructions && <Body>Instructions ? {job.details.instructions}</Body>}
        {!!job.details?.task && job.details.task !== job.details.instructions && <Body>Items / task ? {job.details.task}</Body>}
        {!!job.details?.movingNotes && job.details.movingNotes !== job.details.instructions && <Body>Notes ? {job.details.movingNotes}</Body>}
        {!!job.details?.storePreference && <Body>Store ? {job.details.storePreference}</Body>}
        {!!job.stopNotes?.[stop - 1] && <Body>{job.stopNotes[stop - 1]}</Body>}
      </Card>
      {s.role === "runner" &&
        s.account.profile?.runner_status === "approved" &&
        job.service === "truck" &&
        job.status !== "pending" &&
        job.details?.cargoPhotos.map((path, index) => (
          <PhotoPreview key={path} path={path} label={"Cargo photo " + (index + 1)} assignedCargo />
        ))}
      <JobCall job={job} />
      {(job.status === "accepted" || job.status === "en_route") && <Button variant="secondary" label="Release job" onPress={() => setReleaseVisible(true)} />}
      <ErrorText message={actionState.error} />
      <Button
        label={actionState.busy ? "Updating…" : action}
        disabled={actionState.busy}
        onPress={actionState.run}
      />
    </Page>
  );
}

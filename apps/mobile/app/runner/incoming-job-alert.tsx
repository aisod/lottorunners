import { netFare } from "../../src/earnings";
import { BackHandler, View } from "react-native";
import { ConfirmSheet } from "../../src/ui/feedback/Sheets";
import { colors } from "../../src/ui/theme";
import { useState, useEffect, useRef } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { useStore } from "../../src/store";
import { Page, ErrorText } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
export default function IncomingJob() {
  const s = useStore();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const job = id ? s.pendingJobs.find((j) => j.id === id) : s.pendingJobs[0];
  const [confirmDecline, setConfirmDecline] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [seconds, setSeconds] = useState(60);
  const deadline = useRef(0);
  const [error, setError] = useState("");
  useEffect(() => {
    if (job) deadline.current = s.offerDeadline(job.id);
  }, [job?.id, s.offerDeadline]);
  useEffect(() => {
    if (!job || accepting) return;
    function tick() {
      const remaining = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining && job) {
        s.passJob(job.id);
        router.dismissTo("/");
      }
    }
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [job?.id, accepting]);
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!job || accepting) return false;
      setConfirmDecline(true);
      return true;
    });
    return () => listener.remove();
  }, [job?.id, accepting]);
  if (!job || !s.online || s.approval !== "approved")
    return (
      <Page title="Incoming job alert">
        <Body>This job is no longer available.</Body>
        <Button label="Back to dashboard" onPress={() => router.dismissTo("/")} />
      </Page>
    );
  return (
    <Page title="Incoming job alert">
      <ConfirmSheet visible={confirmDecline} title="Decline this job?" body="This offer will be passed." onClose={() => setConfirmDecline(false)} primary={{ label: "Decline", destructive: true, onPress: () => { setConfirmDecline(false); s.passJob(job.id); router.dismissTo("/"); } }} secondary={{ label: "Keep offer", onPress: () => setConfirmDecline(false) }} />
      <Title>N$ {netFare(job, s.platformFeePercent).toFixed(2)}</Title>
      <Body>Estimated runner pay · {s.services[job.service].label}</Body>
      <Body>Pickup · {job.from}</Body>
      <Body>Destination · {job.dropoffs?.join(" → ") ?? job.to}</Body>
      <Card>
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 60, now: seconds }}
          style={{
            alignSelf: "center",
            borderWidth: 6,
            borderColor: colors.primary,
            borderTopColor: seconds < 45 ? colors.soft : colors.primary,
            borderRightColor: seconds < 30 ? colors.soft : colors.primary,
            borderBottomColor: seconds < 15 ? colors.soft : colors.primary,
            width: 88,
            height: 88,
            borderRadius: 44,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Title>{seconds}s</Title>
        </View>

        <Body>Pickup ETA · {job.etaMin == null ? "Unavailable" : job.etaMin + " min"}</Body>

        <Body>
          Task summary ·{" "}
          {(job.service === "errand"
            ? job.details?.task
            : job.service === "delivery"
              ? job.details?.instructions
              : job.service === "truck"
                ? job.details?.movingNotes
                : undefined) ||
            job.stopNotes?.filter(Boolean).join(" · ") ||
            job.variant ||
            s.services[job.service].label}
        </Body>
      </Card>
      <ErrorText message={error} />
      <Button
        disabled={accepting}
        label={accepting ? "Accepting…" : "Accept job"}
        onPress={async () => {
          if (Date.now() >= deadline.current) {
            s.passJob(job.id);
            router.dismissTo("/");
            return;
          }
          if (
            s.jobs.some(
              (j) =>
                j.runner === s.user.email && j.status !== "completed" && j.status !== "cancelled",
            )
          )
            return setError("Complete your active job first.");
          setAccepting(true);
          if (!(await s.advanceJob(job.id, "pending"))) {
            setError("Could not accept this job. Check availability and try again.");
            setAccepting(false);
            return;
          }
          router.replace({ pathname: "/runner/active-job", params: { id: job.id } });
        }}
      />
      <Button
        label="Decline"
        variant="secondary"
        disabled={accepting}
        onPress={() => setConfirmDecline(true)}
      />
    </Page>
  );
}

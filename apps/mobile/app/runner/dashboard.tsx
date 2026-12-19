import { LoadState } from "../../src/ui/LoadState";
import { useEffect, useRef } from "react";
import { useIsFocused } from "@react-navigation/native";
import { Switch, View } from "react-native";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { netFare } from "../../src/earnings";
import { Map } from "../../src/components/Map";
export default function RunnerDashboard() {
  const s = useStore();
  const active = s.jobs.find(
    (j) => j.runner === s.user.email && !["cancelled", "completed"].includes(j.status),
  );
  const next = active ? undefined : s.pendingJobs[0];
  const focused = useIsFocused();
  const shown = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!s.online) {
      shown.current = undefined;
      return;
    }
    if (focused && s.approval === "approved" && next && shown.current !== next.id) {
      shown.current = next.id;
      router.push({ pathname: "/runner/incoming-job-alert", params: { id: next.id } });
    }
  }, [focused, next?.id, s.online, s.approval]);
  return (
    <Page title="Runner dashboard">
      <Card>
        <Title>Shift status</Title>
        {s.approval !== "approved" ? (
          <Choice
            label="Verification in progress"
            detail="View verification details"
            onPress={() => router.push("/runner/onboarding/verification")}
          />
        ) : (
          <>
            <Body>{s.online ? "Online" : "Offline"}</Body>
            <Switch
              accessibilityLabel="Accept job offers"
              value={s.online}
              onValueChange={s.setOnline}
            />
          </>
        )}
      </Card>
      <Card>
        <Title>Confirmed earnings</Title>
        <Body>Confirmed earnings are unavailable. Completed jobs may not be paid yet.</Body>
        <Button label="Open earnings and payouts" onPress={() => router.push("/runner/earnings")} />
      </Card>
      <Title>Incoming request</Title>
      {active ? (
        <Choice
          label="Resume active job"
          detail={active.from + " → " + active.to}
          onPress={() => router.push({ pathname: "/runner/active-job", params: { id: active.id } })}
        />
      ) : next && s.online && s.approval === "approved" ? (
        <Choice
          label={s.services[next.service].label}
          detail={
            "Estimated pay N$ " + next.fareNad.toFixed(2) + (next.scheduledAt ? " ? " + new Date(next.scheduledAt).toLocaleString() : " ? Now")
          }
          onPress={() =>
            router.push({ pathname: "/runner/incoming-job-alert", params: { id: next.id } })
          }
        />
      ) : (
        <Body>No pending customer requests right now. Stay online to receive new jobs.</Body>
      )}
      <Title>Runner map</Title>
      <View pointerEvents="none">
        <Map center={s.home.point} runners={s.nearbyRunners} />
      </View>
      <LoadState state={s.locationState} />
      <Body muted>
        Windhoek · {s.pendingJobs.length} open requests. {s.nearbyRunners.length} runner locations.
      </Body>
      <Title>Recent activity</Title>
      {s.runnerCompleted.slice(0, 3).map((j) => (
        <Body key={j.id}>
          {s.services[j.service].label} · Estimated pay N$ {netFare(j, s.platformFeePercent).toFixed(2)}
        </Body>
      ))}
      {!s.runnerCompleted.length && (
        <Body>Completed jobs from shared marketplace requests will appear here.</Body>
      )}
      {[
        ["Active job", "active-job"],
        ["View all activity", "activity-history"],
        ["Runner Performance", "performance"],
        ["Settings", "settings"],
      ].map(([label, path]) => (
        <Choice key={path} label={label} onPress={() => router.push(`/runner/${path}`)} />
      ))}
    </Page>
  );
}

import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { earnings, netFare } from "../../src/earnings";
import { Map } from "../../src/components/Map";
export default function RunnerDashboard() {
  const s = useStore();
  const next = s.pendingJobs[0];
  const totals = earnings(s.runnerCompleted);
  return (
    <Page title="Runner Dashboard">
      <Card>
        <Title>Shift status</Title>
        {s.approval !== "approved" ? (
          <Choice
            label="Verification in progress"
            detail="View verification details"
            onPress={() => router.push("/runner/onboarding/verification")}
          />
        ) : (
          <Choice
            label={s.online ? "Online" : "Offline"}
            detail={s.online ? "Go offline" : "Go Online"}
            onPress={() => {
              s.setOnline(!s.online);
              if (!s.online && next)
                router.push({ pathname: "/runner/incoming-job-alert", params: { id: next.id } });
            }}
          />
        )}
      </Card>
      <Card>
        <Title>Today's earnings</Title>
        <Title>N$ {totals.today.toFixed(2)}</Title>
        <Body>This week · N$ {totals.week.toFixed(2)}</Body>
        <Body>This month · N$ {totals.month.toFixed(2)}</Body>
        <Body>Avg per trip · N$ {totals.average.toFixed(2)}</Body>
        <Button label="Open earnings and payouts" onPress={() => router.push("/runner/earnings")} />
      </Card>
      <Title>Incoming request</Title>
      {next && s.online && s.approval === "approved" ? (
        <Choice
          label={s.services[next.service].label}
          detail={next.from + " → " + next.to + " · N$ " + next.fareNad.toFixed(2)}
          onPress={() =>
            router.push({ pathname: "/runner/incoming-job-alert", params: { id: next.id } })
          }
        />
      ) : (
        <Body>No pending customer requests right now. Stay online to receive new jobs.</Body>
      )}
      <Title>Runner map</Title>
      <Map center={s.home.point} runners={s.nearbyRunners} />
      <Body muted>
        Live GPS placeholder · Windhoek. {s.pendingJobs.length} open requests.{" "}
        {s.nearbyRunners.length} nearby mock runners.
      </Body>
      <Title>Recent activity</Title>
      {s.runnerCompleted.slice(0, 3).map((j) => (
        <Body key={j.id}>
          {s.services[j.service].label} · N$ {netFare(j).toFixed(2)}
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

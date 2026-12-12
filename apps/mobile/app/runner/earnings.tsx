import { Transactions } from "../../src/components/Transactions";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { earnings, netFare } from "../../src/earnings";
export default function Earnings() {
  const s = useStore();
  const summary = earnings(s.runnerCompleted, s.platformFeePercent);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return (
    <Page title="Runner Earnings">
      <Card>
        <Body>This week</Body>
        <Title>N$ {summary.week.toFixed(2)}</Title>
        <Body>Today · N$ {summary.today.toFixed(2)}</Body>
        <Body>This month · N$ {summary.month.toFixed(2)}</Body>
        <Body>Avg per trip · N$ {summary.average.toFixed(2)}</Body>
      </Card>
      <Title>Weekly performance</Title>
      {days.map((day, i) => {
        const jobs = s.runnerCompleted.filter(
          (j) =>
            (j.completedAt ?? 0) >= start.getTime() &&
            new Date(j.completedAt ?? 0).getDay() === (i + 1) % 7,
        );
        return (
          <Body key={day}>
            {day} · {jobs.length} trips · N${" "}
            {jobs.reduce((a, j) => a + netFare(j, s.platformFeePercent), 0).toFixed(2)}
          </Body>
        );
      })}
      <Button label="Performance" onPress={() => router.push("/runner/performance")} />
      <Title>Per-job breakdown</Title>
      {s.runnerCompleted.slice(0, 20).map((j) => (
        <Card key={j.id}>
          <Title>{s.services[j.service].label}</Title>
          <Body>Gross · N$ {j.fareNad.toFixed(2)}</Body>
          <Body>Platform fee · N$ {(j.fareNad - netFare(j, s.platformFeePercent)).toFixed(2)}</Body>
          <Body>Net · N$ {netFare(j, s.platformFeePercent).toFixed(2)}</Body>
        </Card>
      ))}
      {!s.runnerCompleted.length && (
        <Body>No completed trips yet. Finish a job to see your per-trip breakdown here.</Body>
      )}
      <Title>Payout history</Title>
      <Transactions />
      <Choice label="Payout details" onPress={() => router.push("/runner/payout-details")} />
    </Page>
  );
}

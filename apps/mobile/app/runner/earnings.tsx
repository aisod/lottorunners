import { Transactions } from "../../src/components/Transactions";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { netFare } from "../../src/earnings";
export default function Earnings() {
  const s = useStore();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return (
    <Page title="Runner Earnings">
      <Card>
        <Title>Confirmed earnings</Title>
        <Body>Confirmed earnings are unavailable. Completed jobs may not be paid yet.</Body>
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
            {day} · {jobs.length} trips
          </Body>
        );
      })}
      <Button label="Performance" onPress={() => router.push("/runner/performance")} />
      <Title>Completed job estimates</Title>
      {s.runnerCompleted.slice(0, 20).map((j) => (
        <Card key={j.id}>
          <Title>{s.services[j.service].label}</Title>
          <Body>Estimated fare · N$ {j.fareNad.toFixed(2)}</Body>
          <Body>Estimated platform fee · N$ {(j.fareNad - netFare(j, s.platformFeePercent)).toFixed(2)}</Body>
          <Body>Estimated runner share · N$ {netFare(j, s.platformFeePercent).toFixed(2)}</Body>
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

import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Title, Body, Card } from "../../src/ui";

export default function Performance() {
  const s = useStore();
  if (s.account.configured) {
    const rated = s.runnerCompleted.flatMap((j) => (j.rating == null ? [] : [j.rating]));
    return (
      <Page title="Runner Performance">
        <Card>
          <Title>Completed jobs</Title>
          <Body>{s.runnerCompleted.length}</Body>
        </Card>
        <Card>
          <Title>Customer rating</Title>
          <Body>
            {rated.length
              ? (rated.reduce((n, v) => n + v, 0) / rated.length).toFixed(1)
              : "No ratings yet."}
          </Body>
        </Card>
      </Page>
    );
  }
  return (
    <Page title="Runner Performance">
      <Card>
        <Body>Weekly score</Body>
        <Title>92 / 100</Title>
        <Body>Top 12% runners in Windhoek Central</Body>
      </Card>
      {s.performance.map(([label, value]) => (
        <Card key={label}>
          <Body>{label}</Body>
          <Title>{value}</Title>
        </Card>
      ))}
      <Card>
        <Title>Performance tips</Title>
        <Body>Keep acceptance above 90% to unlock bonus zones.</Body>
        <Body>Send arrival messages within the first minute.</Body>
        <Body>Complete delivery proof photos on every handover.</Body>
      </Card>
      <Card>
        <Title>Service quality</Title>
        <Body>On-time rate · 94%</Body>
        <Body>Proof uploads · 100% of delivery jobs</Body>
        <Body>Customer compliments · 18 this week</Body>
      </Card>
      <Card>
        <Title>Account notices</Title>
        <Body>No warnings or suspension notices on your account.</Body>
      </Card>
    </Page>
  );
}

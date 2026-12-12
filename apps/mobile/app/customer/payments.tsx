import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Title, Body, Card, Button } from "../../src/ui";

export default function Payments() {
  const s = useStore();
  const mine = s.jobs.filter((j) => j.customer === s.user.email && j.status !== "cancelled");
  return (
    <Page title="Payments">
      <Body muted>Read-only payment placeholder. No money is charged.</Body>
      <Title>Your jobs</Title>
      {mine.length === 0 && <Body>You have no jobs to pay for yet.</Body>}
      {mine.map((job) => (
        <Card key={job.id}>
          <Title>{s.services[job.service].label}</Title>
          <Body>
            {job.from} → {job.to}
          </Body>
          <Body>
            {s.statusLabels[job.status]} · N$ {job.fareNad.toFixed(2)}
          </Body>
          {job.status === "pending" && (
            <>
              <Button
                label={"Pay in full · N$ " + job.fareNad.toFixed(2)}
                disabled
                onPress={() => {}}
              />
              <Button
                label={"Pay first half · N$ " + (Math.round(job.fareNad * 50) / 100).toFixed(2)}
                disabled
                onPress={() => {}}
              />
            </>
          )}
          <Body muted>Checkout unavailable</Body>
        </Card>
      ))}
      <Title>Payment history</Title>
      <Body>{s.account.configured ? "Payment history unavailable." : "No payments yet."}</Body>
    </Page>
  );
}

import { netFare } from "../../src/earnings";
import { EmptyState } from "../../src/ui";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Title, Body, Card } from "../../src/ui";

export default function History() {
  const s = useStore();
  return (
    <Page title="Activity History">
      {!s.runnerCompleted.length && !s.history.length && (
        <EmptyState message="No completed jobs yet." />
      )}
      {s.runnerCompleted.map((j) => (
        <Card key={j.id}>
          <Title>
            {s.services[j.service].label} • {j.id}
          </Title>
          <Body>
            Completed ·{" "}
            {j.completedAt ? new Date(j.completedAt).toLocaleString() : "Time unavailable"}
          </Body>
          <Body>Estimated runner share · N$ {netFare(j, s.platformFeePercent).toFixed(2)}</Body>
        </Card>
      ))}
      {s.history.map(([title, subtitle, amount]) => (
        <Card key={title}>
          <Title>{title}</Title>
          <Body>{subtitle}</Body>
          <Body>N$ {amount}</Body>
        </Card>
      ))}
    </Page>
  );
}

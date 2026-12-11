import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Title, Body, Card } from "../../src/ui";

export default function History() {
  const s = useStore();
  return (
    <Page title="Activity History">
      {s.runnerCompleted.map((j) => (
        <Card key={j.id}>
          <Title>
            {s.services[j.service].label} • {j.id}
          </Title>
          <Body>Completed · {new Date(j.completedAt ?? 0).toLocaleString()}</Body>
          <Body>N$ {j.fareNad.toFixed(2)}</Body>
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

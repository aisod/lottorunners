import { EmptyState } from "../../src/ui";
import { Page } from "../../src/ui/Forms";
import { Title, Body, Card } from "../../src/ui";
import { useBusinessReport } from "../../src/business";
export default function Invoicing() {
  const r = useBusinessReport();
  const periods = [...r.months].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12);
  return (
    <Page title="Invoicing & payments">
      <Card>
        <Title>Current month estimate</Title>
        <Body>N$ {r.mtdSpend.toFixed(2)}</Body>
        <Body>All-time dispatch value · N$ {r.total.toFixed(2)}</Body>
      </Card>
      <Title>Monthly estimates</Title>
      {!periods.length && (
        <EmptyState message="Monthly statements appear after your first dispatch." />
      )}
      {periods.map(([key, amount], i) => {
        const [y, m] = key.split("-").map(Number);
        return (
          <Card key={key}>
            <Title>Statement · {key}</Title>
            <Body>
              {new Date(y, m - 1, 1).toLocaleDateString()} –{" "}
              {new Date(y, m, 0).toLocaleDateString()}
            </Body>
            <Body>N$ {amount.toFixed(2)} · Estimated</Body>
            <Body muted>Invoice export · Not available yet</Body>
          </Card>
        );
      })}
      <Title>Billing insight</Title>
      <Body>
        {r.dispatches.length
          ? r.active.length +
            " open dispatches and " +
            r.dispatches.filter((j) => j.status === "completed").length +
            " completed."
          : "Create a bulk dispatch to start building invoice periods."}
      </Body>
    </Page>
  );
}

import { Page } from "../../src/ui/Forms";
import { Title, Body, Card } from "../../src/ui";
import { useBusinessReport } from "../../src/business";
export default function Invoicing() {
  const r = useBusinessReport();
  const periods = [...r.months].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12);
  return (
    <Page title="Invoicing & payments">
      <Card>
        <Title>Current period (open)</Title>
        <Body>N$ {(periods[0]?.[1] ?? 0).toFixed(2)}</Body>
        <Body>All-time dispatch value · N$ {r.total.toFixed(2)}</Body>
      </Card>
      <Card>
        <Title>Payment methods</Title>
        <Body>Corporate card · Not linked</Body>
        <Body>Bank transfer · Use billing email on file</Body>
      </Card>
      <Title>Invoice history</Title>
      {!periods.length && (
        <Body>No dispatches yet — invoices appear after your first bulk batch.</Body>
      )}
      {periods.map(([key, amount], i) => {
        const [y, m] = key.split("-").map(Number);
        return (
          <Card key={key}>
            <Title>INV-{key.replace("-", "")}</Title>
            <Body>
              {new Date(y, m - 1, 1).toLocaleDateString()} –{" "}
              {new Date(y, m, 0).toLocaleDateString()}
            </Body>
            <Body>
              N$ {amount.toFixed(2)} · {i ? "Recorded" : "Due (open)"}
            </Body>
            <Body muted>Export unavailable</Body>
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

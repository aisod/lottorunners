import { EmptyState } from "../../src/ui";
import { Page } from "../../src/ui/Forms";
import { Title, Body, Card } from "../../src/ui";
import { useBusinessReport } from "../../src/business";
import { BillingDownload } from "../../src/components/BillingDownload";
import { useStore } from "../../src/store";
import type { db } from "../../src/supabase";
import { LoadState } from "../../src/ui/LoadState";
import { useResource } from "../../src/workspace-data";
import { formatLocalDate } from "../../src/format-date";

async function loadPeriods(client: NonNullable<typeof db>): Promise<{ period: string }[]> {
  const result = await client.rpc("my_billing_periods");
  if (!result.data) throw Error("Could not load invoice periods.");
  return result.data;
}

export default function Invoicing() {
  const { account } = useStore();
  const invoices = useResource(account.profile, loadPeriods, () => []);
  const r = useBusinessReport();
  const periods = [...r.months].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12);
  return (
    <Page title="Invoicing & payments">
      <Card>
        <Title>Current month estimate</Title>
        <Body>N$ {r.mtdSpend.toFixed(2)}</Body>
        <Body>All-time dispatch estimates · N$ {r.total.toFixed(2)}</Body>
      </Card>
      <Title>Monthly estimates</Title>
      {!periods.length && (
        <EmptyState message="Monthly statements appear after your first dispatch." />
      )}
      {periods.map(([key, amount]) => {
        const [y, m] = key.split("-").map(Number);
        return (
          <Card key={key}>
            <Title>Statement · {key}</Title>
            <Body>
              {formatLocalDate(new Date(y, m - 1, 1))} – {formatLocalDate(new Date(y, m, 0))}
            </Body>
            <Body>N$ {amount.toFixed(2)} · Estimated</Body>
          </Card>
        );
      })}
      <Title>Verified invoices</Title>
      <LoadState state={invoices} empty={!invoices.data.length && "No closed billing periods with verified payments."}>
        {invoices.data.map(({ period }) => (
          <Card key={period}>
            <Title>{period}</Title>
            <BillingDownload kind="invoice" reference={period} />
          </Card>
        ))}
      </LoadState>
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

import { EmptyState } from "../../src/ui";
import { Transactions } from "../../src/components/Transactions";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Title, Body, ListRow } from "../../src/ui";

export default function Payments() {
  const s = useStore();
  const mine = s.jobs.filter((j) => j.customer === s.user.email && j.status !== "cancelled");
  return (
    <Page title="Payments">
      <Body muted>View your booking fares and recorded payments. Checkout is unavailable.</Body>
      <Title>Booking fares</Title>
      {mine.length === 0 && <EmptyState message="No booking fares yet." />}
      {mine.map((job) => (
        <ListRow
          key={job.id}
          title={job.variant || s.services[job.service].label}
          subtitle={s.statusLabels[job.status] + " · " + job.to}
          value={"N$ " + job.fareNad.toFixed(2)}
        />
      ))}
      <Title>Payment history</Title>
      <Transactions />
    </Page>
  );
}

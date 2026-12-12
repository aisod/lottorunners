import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { ListRow, EmptyState } from "../../src/ui";
export default function Performance() {
  const s = useStore();
  const assigned = s.jobs.filter((j) => j.runner === s.user.email);
  const rated = s.runnerCompleted.flatMap((j) => (j.rating == null ? [] : [j.rating]));
  const pickup = assigned.flatMap((j) =>
    j.arrivedAt && j.acceptedAt && j.arrivedAt >= j.acceptedAt
      ? [(j.arrivedAt - j.acceptedAt) / 60000]
      : [],
  );
  const average = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length;
  const rows = s.account.configured
    ? [
        ["Completed jobs", String(s.runnerCompleted.length)],
        ["Customer rating", rated.length ? average(rated).toFixed(1) : "No ratings yet"],
        [
          "Completion rate",
          assigned.length
            ? Math.round((s.runnerCompleted.length / assigned.length) * 100) + "%"
            : "Unavailable",
        ],
        [
          "Average pickup time",
          pickup.length ? average(pickup).toFixed(1) + " min" : "Unavailable",
        ],
        ["Acceptance rate", "Offer history unavailable"],
      ]
    : s.performance;
  return (
    <Page title="Runner performance">
      {s.account.configured && !assigned.length ? (
        <EmptyState message="No assigned jobs yet." />
      ) : (
        rows.map(([title, value]) => <ListRow key={title} title={title} value={value} />)
      )}
    </Page>
  );
}

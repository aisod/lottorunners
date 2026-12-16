import { EmptyState } from "../../src/ui";
import { useState } from "react";
import { Page, Field } from "../../src/ui/Forms";
import { Title, Body, Card } from "../../src/ui";
import { useBusinessReport } from "../../src/business";
export default function BusinessTeam() {
  const r = useBusinessReport();
  const [query, setQuery] = useState("");
  const partners = new Map<string, typeof r.dispatches>();
  for (const j of r.dispatches) {
    if (j.runner) partners.set(j.runner, [...(partners.get(j.runner) ?? []), j]);
  }
  const filtered = [...partners].filter(([email, jobs]) =>
    (email + " " + (jobs[0]?.runnerName ?? "")).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <Page title="Runner partners">
      <Body muted>Invite teammate · Not available yet</Body>
      <Card>
        <Body>Runner partners · {partners.size}</Body>
        <Body>Monthly dispatch estimates · N$ {r.mtdSpend.toFixed(2)}</Body>
        <Body>Active dispatches · {r.active.length}</Body>
        <Body>Bulk batches · {r.dispatches.length}</Body>
      </Card>
      <Title>Directory</Title>
      <Field label="Search by name or email..." value={query} onChangeText={setQuery} />
      {filtered.map(([email, jobs]) => (
        <Card key={email}>
          <Title>{jobs[0]?.runnerName ?? "Assigned runner"}</Title>
          <Body>{email}</Body>
          <Body>
            Runner partner ·{" "}
            {jobs.some((j) => j.status !== "completed" && j.status !== "cancelled")
              ? "Active"
              : "Past partner"}
          </Body>
          <Body>
            {jobs.length} jobs · N$ {jobs.reduce((sum, j) => sum + j.fareNad, 0).toFixed(2)}
          </Body>
        </Card>
      ))}
      {!filtered.length && <EmptyState message="No matching runner partners." />}
    </Page>
  );
}

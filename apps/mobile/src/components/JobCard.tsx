import { Body, Button, Card, StatusPill } from "../ui";
import type { Job } from "../data";
import { useStore } from "../store";
import { router } from "expo-router";

export function JobCard({ job, onAdvance }: { job: Job; onAdvance?: () => void }) {
  const { services, role } = useStore();
  return (
    <Card>
      <Body>
        {job.batch || job.variant || services[job.service].label} · {job.id} · N${" "}
        {job.fareNad.toFixed(2)}
      </Body>
      <Body muted>
        {job.from} → {job.to}
      </Body>
      <StatusPill status={job.status} />
      {role === "business" && job.batch && (
        <Button
          variant="secondary"
          label="View dispatch"
          onPress={() => router.push({ pathname: "/business/dispatch-detail", params: { id: job.id } })}
        />
      )}
      {onAdvance && job.status !== "completed" && job.status !== "cancelled" ? (
        <Button label={job.status === "pending" ? "Accept job" : "Next step"} onPress={onAdvance} />
      ) : null}
    </Card>
  );
}

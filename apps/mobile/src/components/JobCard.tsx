import { Body, Button, Card } from "../ui";
import type { Job } from "../data";
import { useStore } from "../store";

export function JobCard({ job, onAdvance }: { job: Job; onAdvance?: () => void }) {
  const { services, statusLabels } = useStore();
  return (
    <Card>
      <Body>
        {services[job.service].label} {job.id.replace("job-", "#")} · N$ {job.fareNad.toFixed(2)}
      </Body>
      <Body muted>
        {job.from} → {job.to}
      </Body>
      <Body muted>{statusLabels[job.status]}</Body>
      {onAdvance && job.status !== "completed" && job.status !== "cancelled" ? (
        <Button label={job.status === "pending" ? "Accept job" : "Next step"} onPress={onAdvance} />
      ) : null}
    </Card>
  );
}

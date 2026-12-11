import { Body, Button, Card } from "../ui";
import { SERVICES, STATUS_LABEL, type Job } from "../data";

export function JobCard({ job, onAdvance }: { job: Job; onAdvance?: () => void }) {
  return (
    <Card>
      <Body>
        {SERVICES[job.service].label} {job.id.replace("job-", "#")} · N$ {job.fareNad.toFixed(2)}
      </Body>
      <Body muted>
        {job.from} → {job.to}
      </Body>
      <Body muted>{STATUS_LABEL[job.status]}</Body>
      {onAdvance && job.status !== "completed" ? (
        <Button label={job.status === "pending" ? "Accept job" : "Next step"} onPress={onAdvance} />
      ) : null}
    </Card>
  );
}

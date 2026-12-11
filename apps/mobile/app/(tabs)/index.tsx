import { JobCard } from "../../src/components/JobCard";
import { DEFAULT_ROUTE, SERVICES, type ServiceType } from "../../src/data";
import { useStore } from "../../src/store";
import { Body, Button, Card, Screen, Title } from "../../src/ui";

export default function Home() {
  const { role, jobs, bookJob, advanceJob } = useStore();
  const open = jobs.filter((j) => j.status !== "completed");

  if (role === "customer") {
    return (
      <Screen>
        <Title>What do you need?</Title>
        {(Object.keys(SERVICES) as ServiceType[]).map((service) => (
          <Button
            key={service}
            label={`${SERVICES[service].label} · N$ ${SERVICES[service].fareNad}`}
            onPress={() => bookJob({ service, ...DEFAULT_ROUTE })}
          />
        ))}
        <Body muted>{open.length} open request(s). See Activity.</Body>
      </Screen>
    );
  }

  if (role === "runner") {
    return (
      <Screen>
        <Title>Jobs</Title>
        {open.length === 0 ? <Body muted>No open jobs.</Body> : null}
        {open.map((job) => (
          <JobCard key={job.id} job={job} onAdvance={() => advanceJob(job.id)} />
        ))}
      </Screen>
    );
  }

  // Business and admin: placeholder dashboard for the backlog tickets.
  return (
    <Screen>
      <Title>{role === "business" ? "Business dashboard" : "Admin dashboard"}</Title>
      <Card>
        <Body>Open jobs: {open.length}</Body>
        <Body>Completed jobs: {jobs.length - open.length}</Body>
      </Card>
    </Screen>
  );
}

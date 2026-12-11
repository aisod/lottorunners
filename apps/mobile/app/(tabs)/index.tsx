import { JobCard } from "../../src/components/JobCard";
import { CustomerHome } from "../../src/components/CustomerHome";
import { useStore } from "../../src/store";
import { Body, Card, Screen, Title } from "../../src/ui";

export default function Home() {
  const { role, jobs, advanceJob } = useStore();
  const open = jobs.filter((j) => j.status !== "completed");

  if (role === "customer") {
    return <CustomerHome />;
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

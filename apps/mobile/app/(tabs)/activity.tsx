import { JobCard } from "../../src/components/JobCard";
import { useStore } from "../../src/store";
import { Body, Screen } from "../../src/ui";

export default function Activity() {
  const { jobs } = useStore();
  return (
    <Screen>
      {jobs.length === 0 ? <Body muted>Nothing yet.</Body> : null}
      {jobs.map((job) => (
        <JobCard key={job.id} job={job} />
      ))}
    </Screen>
  );
}

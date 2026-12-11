import RunnerDashboard from "../runner/dashboard";
import BusinessDashboard from "../business/dashboard";
import { CustomerHome } from "../../src/components/CustomerHome";
import { useStore } from "../../src/store";
import { Body, Card, Screen, Title } from "../../src/ui";

export default function Home() {
  const { role, jobs } = useStore();
  const open = jobs.filter((j) => j.status !== "completed");

  if (role === "customer") {
    return <CustomerHome />;
  }

  if (role === "runner") {
    return <RunnerDashboard />;
  }

  if (role === "business") return <BusinessDashboard />;
  return (
    <Screen>
      <Title>Admin dashboard</Title>
      <Card>
        <Body>Open jobs: {open.length}</Body>
        <Body>Completed jobs: {jobs.length - open.length}</Body>
      </Card>
    </Screen>
  );
}

import { Linking } from "react-native";
import { Button } from "../../src/ui";
import RunnerDashboard from "../runner/dashboard";
import BusinessDashboard from "../business/dashboard";
import { CustomerHome } from "../../src/components/CustomerHome";
import { useStore } from "../../src/store";
import { Body, Card, Screen, Title } from "../../src/ui";

export default function Home() {
  const { role, jobs } = useStore();
  const open = jobs.filter((j) => j.status !== "completed" && j.status !== "cancelled");

  if (role === "customer") {
    return <CustomerHome />;
  }

  if (role === "runner") {
    return <RunnerDashboard />;
  }

  if (role === "business") return <BusinessDashboard />;
  return (
    <Screen>
      <Title>Use the web admin</Title>
      {!!process.env.EXPO_PUBLIC_API_URL && <Button label="Open web admin" onPress={() => { void Linking.openURL(process.env.EXPO_PUBLIC_API_URL!).catch(() => {}); }} />}
      <Card>
        <Body>Open jobs: {open.length}</Body>
        <Body>Completed jobs: {jobs.filter((j) => j.status === "completed").length}</Body>
      </Card>
    </Screen>
  );
}

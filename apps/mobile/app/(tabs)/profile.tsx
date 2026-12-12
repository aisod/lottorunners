import { useStore } from "../../src/store";
import CustomerProfile from "../customer/profile";
import RunnerSettings from "../runner/settings";
import BusinessSettings from "../business/settings";
import { AccountActions } from "../../src/components/AccountActions";
import { Body, Card, Screen, Title } from "../../src/ui";

export default function Profile() {
  const { role, user } = useStore();
  if (role === "customer") return <CustomerProfile />;
  if (role === "runner") return <RunnerSettings />;
  if (role === "business") return <BusinessSettings />;
  return (
    <Screen>
      <Title>{user.name}</Title>
      <Card>
        <Body>{user.email}</Body>
        <Body>{user.phone}</Body>
        <Body muted>Role: {role}</Body>
      </Card>
      <AccountActions />
    </Screen>
  );
}

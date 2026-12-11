import { useStore } from "../../src/store";
import { Body, Card, Screen, Title } from "../../src/ui";

export default function Profile() {
  const { role, user } = useStore();
  return (
    <Screen>
      <Title>{user.name}</Title>
      <Card>
        <Body>{user.email}</Body>
        <Body>{user.phone}</Body>
        <Body muted>Role: {role}</Body>
      </Card>
    </Screen>
  );
}

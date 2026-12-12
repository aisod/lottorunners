import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";

export default function Packages() {
  const s = useStore();
  return (
    <Page title="Subscription packages">
      {s.packages.map((p) => (
        <Card key={p.title}>
          <Title>{p.title}</Title>
          <Body>{p.perks}</Body>
          <Body>N$ {p.price} / month</Body>
          <Button disabled label="Choose plan" onPress={() => {}} />
        </Card>
      ))}
      <Body>Subscription purchases are unavailable.</Body>
    </Page>
  );
}

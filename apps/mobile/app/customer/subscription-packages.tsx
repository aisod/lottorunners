import { useState } from "react";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";

export default function Packages() {
  const s = useStore();
  const [message, setMessage] = useState("");
  return (
    <Page title="Subscription packages">
      {s.packages.map((p) => (
        <Card key={p.title}>
          <Title>{p.title}</Title>
          <Body>{p.perks}</Body>
          <Body>N$ {p.price} / month</Body>
          <Button
            label="Choose plan"
            onPress={() => setMessage("Subscription plans are not available for purchase yet.")}
          />
        </Card>
      ))}
      <Body>{message}</Body>
    </Page>
  );
}

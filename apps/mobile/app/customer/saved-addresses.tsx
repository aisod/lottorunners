import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Title, Body, Card } from "../../src/ui";

export default function SavedAddresses() {
  const s = useStore();
  return (
    <Page title="Saved addresses">
      {s.places.slice(0, 2).map((place, i) => (
        <Card key={place.label}>
          <Title>{i ? "Work" : "Home"}</Title>
          <Body>{place.label}</Body>
        </Card>
      ))}
    </Page>
  );
}

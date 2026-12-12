import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field, ErrorText } from "../../src/ui/Forms";
import { Button, Title, Body } from "../../src/ui";
import { RouteStops } from "../../src/components/RouteStops";
export default function MovingDetails() {
  const s = useStore();
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState("");
  function submit() {
    if (!s.stops.pickup) return setError("Set a pickup location.");
    if (!s.stops.destination) return setError("Set a drop-off location.");
    if (!s.details.movingNotes.trim()) return setError("Describe what you are moving.");
    s.selectService("truck");
    router.push("/customer/review-schedule");
  }
  return (
    <Page title="Truck request">
      <Title>Heavy cargo logistics</Title>
      <Body>Accurate details help us dispatch the right vehicle and equipment.</Body>
      <Title>Route details</Title>
      <RouteStops stops={s.stops} onChange={s.setStops} />
      <Field
        multiline
        maxLength={500}
        label="Cargo description"
        placeholder="Describe items (e.g. 3× double beds, industrial fridge, building materials…)"
        value={s.details.movingNotes}
        onChangeText={(movingNotes) => s.updateDetails({ movingNotes })}
      />
      <Body muted>{s.details.movingNotes.length}/500 characters</Body>
      <Title>Item photos</Title>
      {["Main item", "Side view", "Obstacles"].map((slot) => (
        <Choice
          key={slot}
          label={slot}
          detail="Optional photo upload placeholder"
          onPress={() => setPhoto(slot)}
        />
      ))}
      {!!photo && <Body>{photo}: camera and uploads are unavailable in this mock.</Body>}
      <Title>Need extra helpers?</Title>
      <Body>Request up to 2 additional loaders</Body>
      {[0, 1, 2].map((helpers) => (
        <Choice
          key={helpers}
          label={String(helpers)}
          selected={s.details.helpers === helpers}
          onPress={() => s.updateDetails({ helpers })}
        />
      ))}
      <ErrorText message={error} />
      <Button label="Estimate price & request" onPress={submit} />
    </Page>
  );
}

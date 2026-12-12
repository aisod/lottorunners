import { BookingFareBar } from "../../src/ui/Fare";
import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field, ErrorText } from "../../src/ui/Forms";
import { SectionTitle, Body } from "../../src/ui";
import { RouteStops } from "../../src/components/RouteStops";
export default function MovingDetails() {
  const s = useStore();
  const [error, setError] = useState("");
  function submit() {
    if (!s.stops.pickup) return setError("Set a pickup location.");
    if (!s.stops.destination) return setError("Set a drop-off location.");
    if (!s.details.movingNotes.trim()) return setError("Describe what you are moving.");
    s.selectService("truck");
    router.push("/customer/review-schedule");
  }
  return (
    <Page
      title="Moving details"
      step="Step 2 of 3"
      footer={<BookingFareBar service="truck" label="Review move" onPress={submit} />}
    >
      <SectionTitle>Pickup and drop-off</SectionTitle>
      <RouteStops stops={s.stops} onChange={s.setStops} />
      <Field
        multiline
        maxLength={500}
        label="Cargo description (required)"
        placeholder="Describe items (e.g. 3× double beds, industrial fridge, building materials…)"
        value={s.details.movingNotes}
        onChangeText={(movingNotes) => s.updateDetails({ movingNotes })}
      />
      <Body muted>{s.details.movingNotes.length}/500 characters</Body>
      <SectionTitle>Need extra helpers?</SectionTitle>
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
    </Page>
  );
}

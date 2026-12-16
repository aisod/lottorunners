import { PrivatePhoto, PhotoPreview } from "../../src/components/PrivatePhoto";
import { BookingFareBar } from "../../src/ui/Fare";
import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field, ErrorText } from "../../src/ui/Forms";
import { SectionTitle, Body } from "../../src/ui";
import { RouteStops } from "../../src/components/RouteStops";
export default function MovingDetails() {
  const s = useStore();
  const [uploading, setUploading] = useState(false);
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
      footer={
        <BookingFareBar service="truck" disabled={uploading} label="Review move" onPress={submit} />
      }
    >
      <SectionTitle>Pickup and drop-off</SectionTitle>
      <RouteStops stops={s.stops} onChange={s.setStops} />
      <ErrorText message={error.startsWith("Set") ? error : ""} />
      <Field
        multiline
        maxLength={500}
        label="Cargo description (required)"
        placeholder="Describe items (e.g. 3× double beds, industrial fridge, building materials…)"
        value={s.details.movingNotes}
        onChangeText={(movingNotes) => s.updateDetails({ movingNotes })}
      />
      <ErrorText message={error.startsWith("Describe") ? error : ""} />
      <Body muted>{s.details.movingNotes.length}/500 characters</Body>
      {s.details.cargoPhotos.map((path, i) => (
        <PhotoPreview key={path} path={path} label={"Cargo photo " + (i + 1)} />
      ))}
      <PrivatePhoto
        label="Cargo photo (optional)"
        slot="cargo"
        onBusy={setUploading}
        onSave={(path) => s.updateDetails({ cargoPhotos: [...s.details.cargoPhotos, path] })}
      />
      <SectionTitle>Need extra helpers?</SectionTitle>
      <Body>Request up to 2 additional loaders at N$ {s.helperFee.toFixed(2)} each.</Body>
      {[0, 1, 2].map((helpers) => (
        <Choice
          key={helpers}
          label={String(helpers)}
          selected={s.details.helpers === helpers}
          onPress={() => s.updateDetails({ helpers })}
        />
      ))}
    </Page>
  );
}

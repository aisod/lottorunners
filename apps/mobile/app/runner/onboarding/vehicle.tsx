import { LoadState } from "../../../src/ui/LoadState";
import { PrivatePhoto } from "../../../src/components/PrivatePhoto";
import { evidencePath, runnerPhotoLockMessage } from "../../../src/private-images";
import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../../src/store";
import { Page, Choice, Field, ErrorText, useAction } from "../../../src/ui/Forms";
import { Button, Title, Body } from "../../../src/ui";

export default function Vehicle() {
  const s = useStore();
  const v = s.vehicle;
  const path = s.account.profile && evidencePath(s.account.profile.id, "vehicle");
  const photo = path && s.evidence.paths.includes(path) ? path : undefined;
  const lockMessage = runnerPhotoLockMessage(s.account.profile?.runner_status);
  const [attempted, setAttempted] = useState(false);
  const errors = {
    type: v.type ? "" : "Choose a vehicle type.",
    model: v.model.trim() ? "" : "Enter a vehicle make and model.",
    year:
      /^\d{4}$/.test(v.year) && +v.year >= 1900 && +v.year <= new Date().getFullYear() + 1
        ? ""
        : "Enter a valid model year.",
    plate: v.registration.trim() ? "" : "Enter the registration number.",
    photo: photo ? "" : "Add a vehicle photo.",
  };
  const { run, busy, error } = useAction(async () => {
    setAttempted(true);
    if (Object.values(errors).some(Boolean)) return;
    await s.saveRunnerMetadata({
      mobile_type: v.type,
      mobile_model: v.model.trim(),
      mobile_year: v.year,
      mobile_registration: v.registration.trim(),
    });
    router.push("/runner/onboarding/banking");
  }, "Could not save vehicle details.");
  return (
    <Page step="Runner setup · 3 of 6" title="Runner setup">
      <Title>Vehicle Details</Title>
      <Body>Provide the vehicle you will use on the Lotto Runners network.</Body>
      <Title>Vehicle Type</Title>
      {["Sedan", "SUV", "Bakkie", "Truck"].map((type) => (
        <Choice
          key={type}
          label={type}
          selected={v.type === type}
          onPress={() => s.updateVehicle({ type })}
        />
      ))}
      {attempted && <ErrorText message={errors.type} />}
      <Field
        label="Vehicle Make & Model"
        placeholder="e.g. Toyota Hilux"
        value={v.model}
        onChangeText={(model) => s.updateVehicle({ model })}
      />
      {attempted && <ErrorText message={errors.model} />}
      <Field
        maxLength={4}
        label="Year"
        placeholder="YYYY"
        keyboardType="number-pad"
        value={v.year}
        onChangeText={(year) => s.updateVehicle({ year })}
      />
      {attempted && <ErrorText message={errors.year} />}
      <Field
        label="Registration Number"
        placeholder="Enter number plate"
        value={v.registration}
        onChangeText={(registration) => s.updateVehicle({ registration })}
      />
      {attempted && <ErrorText message={errors.plate} />}
      {!!lockMessage && <Body>{lockMessage}</Body>}
      <LoadState state={s.evidence}>
        <PrivatePhoto
          slot="vehicle"
          label="Vehicle photo"
          path={photo}
          onSave={s.evidence.record}
          readOnly={!!lockMessage}
        />
      </LoadState>
      {attempted && <ErrorText message={errors.photo} />}
      <ErrorText message={error} />
      <Button label="Continue to payout details" disabled={busy} onPress={run} />
    </Page>
  );
}

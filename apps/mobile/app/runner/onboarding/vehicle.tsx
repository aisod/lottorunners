import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../../src/store";
import { Page, Choice, Field, ErrorText } from "../../../src/ui/Forms";
import { Button, Title, Body } from "../../../src/ui";

export default function Vehicle() {
  const s = useStore();
  const v = s.vehicle;
  const [error, setError] = useState("");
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
      <Field
        label="Vehicle Make & Model"
        placeholder="e.g. Toyota Hilux"
        value={v.model}
        onChangeText={(model) => s.updateVehicle({ model })}
      />
      <Field
        maxLength={4}
        label="Year"
        placeholder="YYYY"
        keyboardType="number-pad"
        value={v.year}
        onChangeText={(year) => s.updateVehicle({ year })}
      />
      <Field
        label="Registration Number"
        placeholder="Enter number plate"
        value={v.registration}
        onChangeText={(registration) => s.updateVehicle({ registration })}
      />
      <Title>Vehicle Photo</Title>
      {s.account.configured ? (
        <Body>Vehicle photo uploads are unavailable.</Body>
      ) : (
        ["Upload Gallery", "Take Photo"].map((name) => (
          <Choice
            key={name}
            label={name}
            detail="Photo placeholder"
            onPress={() => s.updateVehicle({ photo: true })}
          />
        ))
      )}
      {v.photo && <Body>Mock vehicle photo selected.</Body>}
      <ErrorText message={error} />
      <Button
        label="Continue to payout details"
        onPress={() =>
          v.type && v.model.trim() && /^\d{4}$/.test(v.year) && v.registration.trim()
            ? router.push("/runner/onboarding/banking")
            : setError("Complete the vehicle details.")
        }
      />
    </Page>
  );
}

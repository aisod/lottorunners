import { BookingFareBar } from "../../src/ui/Fare";
import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Field, ErrorText } from "../../src/ui/Forms";
import { Title, Body } from "../../src/ui";
import { isShoppingErrand } from "../../src/data";

export default function ErrandDetails() {
  const s = useStore();
  const [error, setError] = useState("");
  const d = s.details;
  const shopping = isShoppingErrand(s.errand.id);
  function submit() {
    const errors = [];
    if (!s.stops.pickup) errors.push("Set a pickup location on the errand screen or home map.");
    if (!s.stops.destination)
      errors.push("Set a destination on the errand type screen or home map.");
    if (!d.task.trim() && !(shopping && d.storePreference.trim()))
      errors.push("Add a shopping list or task description.");
    if (
      (d.budget.trim() || s.errand.id === "personal_shopper") &&
      (!Number.isFinite(Number(d.budget)) || Number(d.budget) <= 0)
    )
      errors.push("Enter a budget estimate for this errand type.");
    if (
      s.errand.id === "queue_sitting" &&
      (!Number.isSafeInteger(Number(d.duration)) || Number(d.duration) <= 0)
    )
      errors.push("Enter how long the runner should wait or hold the spot (minutes).");
    if (errors.length) return setError(errors[0]);
    s.selectService("errand");
    router.push("/customer/review-schedule");
  }
  return (
    <Page
      title="Errand details"
      step="Step 2 of 3"
      footer={<BookingFareBar service="errand" label="Review request" onPress={submit} />}
    >
      <Title>{s.errand.id === "special_runs" ? "Special Runs" : s.errand.label}</Title>
      <Body>{s.errand.overview}</Body>
      {shopping && (
        <Field
          label="Store preference (optional)"
          placeholder="e.g., Woermann Brock, Spar"
          value={d.storePreference}
          onChangeText={(storePreference) => s.updateDetails({ storePreference })}
        />
      )}
      <Field
        multiline
        label="Task details"
        placeholder={s.errand.hint}
        value={d.task}
        onChangeText={(task) => s.updateDetails({ task })}
      />
      <ErrorText message={error.startsWith("Add a shopping") ? error : ""} />
      <Field
        label={
          s.errand.id === "personal_shopper" ? "Budget in N$ (required)" : "Budget in N$ (optional)"
        }
        placeholder="0.00"
        keyboardType="decimal-pad"
        value={d.budget}
        onChangeText={(budget) => s.updateDetails({ budget })}
      />
      <ErrorText message={error.startsWith("Enter a budget") ? error : ""} />
      {s.errand.id === "queue_sitting" && (
        <Field
          label="How long should the runner wait? (minutes)"
          keyboardType="number-pad"
          value={d.duration}
          onChangeText={(duration) => s.updateDetails({ duration })}
        />
      )}
      <ErrorText message={error.startsWith("Enter how long") ? error : ""} />
      <ErrorText message={error.startsWith("Set a") ? error : ""} />
    </Page>
  );
}

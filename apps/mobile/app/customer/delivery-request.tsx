import { BookingFareBar } from "../../src/ui/Fare";
import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field, ErrorText } from "../../src/ui/Forms";
import { SectionTitle } from "../../src/ui";
import { RouteStops } from "../../src/components/RouteStops";
export default function DeliveryRequest() {
  const s = useStore();
  const [attempted, setAttempted] = useState(false);
  const stopsError = !s.stops.pickup
    ? "Choose your pickup."
    : !s.stops.destination
      ? "Choose a drop-off."
      : "";
  const instructionsError = s.details.instructions.trim()
    ? ""
    : "Describe the parcel or add delivery instructions.";
  function submit() {
    setAttempted(true);
    if (stopsError || instructionsError) return;
    s.selectService("delivery");
    router.push("/customer/review-schedule");
  }
  return (
    <Page
      title="Delivery details"
      step="Step 1 of 2"
      footer={<BookingFareBar service="delivery" label="Review delivery" onPress={submit} />}
    >
      <RouteStops stops={s.stops} onChange={s.setStops} />
      {attempted && <ErrorText message={stopsError} />}
      <SectionTitle>Package size</SectionTitle>
      {["Document", "Small Box", "Medium Box"].map((size) => (
        <Choice
          key={size}
          label={size}
          selected={s.details.packageSize === size}
          onPress={() => s.updateDetails({ packageSize: size })}
        />
      ))}
      <Field
        multiline
        label="Delivery instructions (required)"
        placeholder="Describe the parcel and where to hand it over."
        value={s.details.instructions}
        onChangeText={(instructions) => s.updateDetails({ instructions })}
      />
      <ErrorText message={attempted ? instructionsError : ""} />
    </Page>
  );
}

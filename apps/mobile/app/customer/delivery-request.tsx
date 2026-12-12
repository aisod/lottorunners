import { BookingFareBar } from "../../src/ui/Fare";
import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field, ErrorText } from "../../src/ui/Forms";
import { Button, Title, Body } from "../../src/ui";
import { RouteStops } from "../../src/components/RouteStops";
export default function DeliveryRequest() {
  const s = useStore();
  const [error, setError] = useState("");
  const [help, setHelp] = useState(false);
  function submit() {
    const errors = [];
    if (!s.stops.pickup) errors.push("Choose a pickup from search (or set a pin on the home map).");
    if (!s.stops.destination)
      errors.push("Choose a drop-off from search (or set a pin on the home map).");
    if (!s.details.instructions.trim()) errors.push("Add delivery instructions or parcel details.");
    if (errors.length) return setError(errors.join("\n"));
    s.selectService("delivery");
    router.push("/customer/review-schedule");
  }
  return (
    <Page
      title="Delivery details"
      step="Step 1 of 2"
      footer={<BookingFareBar service="delivery" label="Review delivery" onPress={submit} />}
    >
      <Button label="Help" onPress={() => setHelp(!help)} />
      {help && (
        <Body>
          Enter pickup and drop-off addresses, choose package size, then continue to review and
          confirm your booking.
        </Body>
      )}
      <RouteStops stops={s.stops} onChange={s.setStops} />
      <Title>Package Size</Title>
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
        label="Special Delivery Instructions"
        placeholder="Gate code, floor number, or specific delivery handling instructions..."
        value={s.details.instructions}
        onChangeText={(instructions) => s.updateDetails({ instructions })}
      />
      <ErrorText message={error} />
      <Body muted>Transparent pricing. No hidden fees.</Body>
    </Page>
  );
}

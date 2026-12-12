import { BookingFareBar } from "../../src/ui/Fare";
import { useState } from "react";

import { router } from "expo-router";
import { useStore } from "../../src/store";
import { RouteStops } from "../../src/components/RouteStops";
import { Page, Choice, ErrorText } from "../../src/ui/Forms";
import { Button, Body, Title, Card } from "../../src/ui";
export default function ChooseService() {
  const store = useStore();
  const [ride, setRide] = useState(store.ride);
  const [stops, setStops] = useState(store.stops);
  const [error, setError] = useState("");
  function confirm() {
    if (!stops.pickup) return setError("Set a pickup location using search or the home map.");
    if (!stops.destination) return setError("Set a destination using search or the home map.");
    store.setStops(stops);
    store.setRide(ride);
    store.selectService("ride");
    router.push("/customer/review-schedule");
  }
  return (
    <Page
      title="Choose a ride"
      step="Step 1 of 2"
      footer={<BookingFareBar service="ride" stops={stops} label="Continue" onPress={confirm} />}
    >
      <RouteStops stops={stops} onChange={setStops} />
      <Body muted>4 options</Body>
      {store.rides.map((option) => (
        <Choice
          key={option.id}
          label={option.label}
          selected={ride.id === option.id}
          onPress={() => setRide(option)}
        >
          <Body>Base fare · N$ {store.rates.ride[0].toFixed(2)}</Body>
        </Choice>
      ))}
      <ErrorText message={error} />
    </Page>
  );
}

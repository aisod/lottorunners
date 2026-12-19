import { BookingFareBar } from "../../src/ui/Fare";
import { useState } from "react";

import { router } from "expo-router";
import { useStore } from "../../src/store";
import { RouteStops } from "../../src/components/RouteStops";
import { Page, Choice, ErrorText } from "../../src/ui/Forms";
import { Body, Button, SectionTitle } from "../../src/ui";
export default function ChooseService() {
  const store = useStore();
  const { ride, setRide, stops, setStops } = store;
  const [error, setError] = useState("");
  function confirm() {
    if (!stops.pickup) return setError("Choose your pickup from saved places or the map.");
    if (!stops.destination)
      return setError("Choose your destination from saved places or the map.");
    setRide(store.rides[0]);
    store.selectService("ride");
    router.push("/customer/review-schedule");
  }
  return (
    <Page
      title="Choose a ride"
      step="Step 1 of 2"
      footer={<BookingFareBar service="ride" stops={stops} label="Review ride" onPress={confirm} />}
    >
      <RouteStops stops={stops} onChange={setStops} />
      <ErrorText message={error} />
      <SectionTitle>Ride options</SectionTitle>
      {store.rides.slice(0, 1).map((option) => (
        <Choice
          key={option.id}
          label={option.label}
          selected={ride.id === option.id}
          onPress={() => setRide(option)}
        >
          <Body>Base fare · N$ {store.rates.ride[0].toFixed(2)}</Body>
        </Choice>
      ))}
      <Button label="Book bus seats" variant="secondary"
        onPress={() => router.push({ pathname: "/customer/travel", params: { kind: "bus" } })} />
      <Button label="Plan recurring rides" variant="secondary"
        onPress={() => router.push({ pathname: "/customer/travel", params: { kind: "contract" } })} />
    </Page>
  );
}

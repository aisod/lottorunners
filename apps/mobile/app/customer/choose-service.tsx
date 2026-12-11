import { useState } from "react";
import { Text } from "react-native";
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
    <Page title="Lotto Runners">
      <RouteStops stops={stops} onChange={setStops} />
      <Title>Choose a ride</Title>
      <Body muted>4 options</Body>
      {store.rides.map((option) => (
        <Choice
          key={option.id}
          label={option.label}
          detail={option.eta}
          selected={ride.id === option.id}
          onPress={() => setRide(option)}
        >
          <Body>N$ {option.price.toFixed(2)}</Body>
          {"oldPrice" in option && (
            <Text style={{ textDecorationLine: "line-through" }}>
              N$ {option.oldPrice.toFixed(2)}
            </Text>
          )}
        </Choice>
      ))}
      <ErrorText message={error} />
      <Card>
        <Body>Wallet</Body>
        <Body>Est. N$ {ride.price.toFixed(2)}</Body>
      </Card>
      <Button label="Confirm Selection" onPress={confirm} />
    </Page>
  );
}

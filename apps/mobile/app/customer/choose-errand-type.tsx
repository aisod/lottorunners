import { BookingFareBar } from "../../src/ui/Fare";
import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { BrandArt } from "../../src/components/BrandArt";
import { RouteStops } from "../../src/components/RouteStops";
import { Page, Field, Choice, ErrorText } from "../../src/ui/Forms";
import { Body, Title } from "../../src/ui";
const art = {
  personal_shopper: "errand",
  delivery: "delivery",
  other: "special",
  queue_sitting: "queue",
  documents: "document",
  licence_disc: "document",
  elderly_assistance: "pensioner",
  pharmacy_runs: "delivery",
  special_runs: "pensioner",
} as const;
export default function ChooseErrandType() {
  const store = useStore();
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const selected = store.errand;
  function continueBooking() {
    if (!store.stops.pickup) return setError("Choose your pickup from saved places or the map.");
    if (!store.stops.destination)
      return setError("Choose your destination from saved places or the map.");
    store.selectService("errand");
    router.push("/customer/errand-details");
  }
  const options = store.errands.filter(
    (item) =>
      item.id !== "delivery" &&
      (item.label + " " + item.description).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const shopping = selected.id === "personal_shopper" || selected.id === "pharmacy_runs";
  return (
    <Page
      title="Choose an errand"
      step="Step 1 of 3"
      footer={
        <BookingFareBar service="errand" label="Enter errand details" onPress={continueBooking} />
      }
    >
      <RouteStops
        stops={store.stops}
        onChange={store.setStops}
        pickupLabel={shopping ? "Shop or pharmacy" : "Pick up"}
        destinationLabel={shopping ? "Deliver to" : "Destination"}
      />
      <ErrorText message={error} />
      <Field
        label="Search services"
        placeholder="Search services..."
        value={query}
        onChangeText={setQuery}
      />
      <Title>What do you need?</Title>
      <Body>Select a specific errand type below.</Body>
      {!options.length && <Body>No matching services.</Body>}
      {options.map((option) => (
        <Choice
          key={option.id}
          label={option.label}
          detail={option.description}
          selected={selected.id === option.id}
          onPress={() => store.setErrand(option)}
          art={<BrandArt name={art[option.id]} size={48} />}
        />
      ))}
    </Page>
  );
}

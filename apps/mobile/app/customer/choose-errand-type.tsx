import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import type { Errand } from "../../src/data";
import { RouteStops } from "../../src/components/RouteStops";
import { Page, Field, Choice, ErrorText } from "../../src/ui/Forms";
import { Body, Title } from "../../src/ui";
export default function ChooseErrandType() {
  const store = useStore();
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  function pick(option: Errand) {
    if (!store.stops.pickup)
      return setError("Set a pickup using search above or a pin on the home map.");
    if (!store.stops.destination)
      return setError("Set a destination using search above or a pin on the home map.");
    store.setErrand(option);
    store.selectService("errand");
    router.push("/customer/errand-details");
  }
  const options = store.errands.filter((item) =>
    (item.label + " " + item.description).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <Page title="Errand Services">
      <RouteStops stops={store.stops} onChange={store.setStops} />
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
          onPress={() => pick(option)}
        />
      ))}
    </Page>
  );
}

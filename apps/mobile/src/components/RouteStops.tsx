import { useState } from "react";
import { Keyboard } from "react-native";
import type { Stops } from "../data";
import { useStore } from "../store";
import { Body, Card } from "../ui";
import { Field, Choice } from "../ui/Forms";
export function RouteStops({
  stops,
  onChange,
  pickupLabel = "Pick up",
  destinationLabel = "Destination",
}: {
  stops: Stops;
  onChange: (value: Stops) => void;
  pickupLabel?: string;
  destinationLabel?: string;
}) {
  const { places } = useStore();
  const [active, setActive] = useState<keyof Stops | null>(null);
  const [query, setQuery] = useState("");
  const matches = places.filter((p) => p.label.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Card>
      <Body muted>Mock address search · Windhoek</Body>
      {(["pickup", "destination"] as const).map((key) => (
        <Field
          key={key}
          label={key === "pickup" ? pickupLabel : destinationLabel}
          placeholder={key === "pickup" ? "Where from?" : "Where to?"}
          value={active === key ? query : (stops[key]?.label ?? "")}
          onFocus={() => {
            setActive(key);
            setQuery(stops[key]?.label ?? "");
          }}
          selectTextOnFocus
          onChangeText={(text) => {
            setQuery(text);
            onChange({ ...stops, [key]: null });
          }}
        />
      ))}
      {active &&
        matches.map((place) => (
          <Choice
            key={place.label}
            label={place.label}
            onPress={() => {
              onChange({ ...stops, [active]: place });
              setActive(null);
              Keyboard.dismiss();
            }}
          />
        ))}
      {active && !matches.length && <Body muted>No matching mock addresses.</Body>}
    </Card>
  );
}

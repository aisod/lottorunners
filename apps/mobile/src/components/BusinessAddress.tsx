import type { MapPoint } from "../data";
import { canPickOnMap, Map } from "./Map";
import { MapAddressPrompt } from "./MapAddressPrompt";
import { Button, Body } from "../ui";
import { Keyboard } from "react-native";
import { LoadState } from "../ui/LoadState";
import { useState } from "react";
import { useStore } from "../store";
import { Choice, Field } from "../ui/Forms";
import { View } from "react-native";
export function BusinessAddress({
  label,
  value,
  point,
  onChange,
}: {
  label: string;
  value: string;
  point?: MapPoint;
  onChange: (value: string, point?: MapPoint) => void;
}) {
  const { places, saved, home } = useStore();
  const [open, setOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapPoint, setMapPoint] = useState<MapPoint | null>(null);
  const matches = places.filter((p) =>
    (p.label + " " + p.nickname).toLowerCase().includes(value.trim().toLowerCase()),
  );
  return (
    <View>
      <MapAddressPrompt
        point={mapPoint}
        onCancel={() => setMapPoint(null)}
        onChoose={(stop) => {
          onChange(stop.label, stop.point);
          setMapPoint(null);
          setMapOpen(false);
          setOpen(false);
        }}
      />
      <Field
        label={label}
        value={value}
        onFocus={() => setOpen(true)}
        onChangeText={(v) => {
          onChange(v);
          setOpen(true);
        }}
      />
      {canPickOnMap && (
        <Button
          variant="subtle"
          label={mapOpen ? "Close map" : point ? "Adjust pin" : "Choose on map"}
          onPress={() => {
            Keyboard.dismiss();
            setMapOpen(!mapOpen);
            setOpen(false);
          }}
        />
      )}
      {mapOpen && (
        <>
          <Body muted>Tap the location for {label.toLowerCase()}.</Body>
          <Map
            height={208}
            center={point ?? home.point}
            runners={[]}
            onPick={(position) => {
              if (!value.trim()) {
                setMapPoint(position);
              } else {
                onChange(value.trim(), position);
                setMapOpen(false);
                setOpen(false);
              }
            }}
          />
        </>
      )}
      {open && (
        <LoadState
          state={saved}
          empty={
            !matches.length &&
            (places.length
              ? "No matching saved addresses."
              : canPickOnMap
                ? "Choose a pin or save a dispatch address in Business settings."
                : "Save a dispatch address in Business settings.")
          }
        >
          {matches.map((p) => (
            <Choice
              key={p.id}
              label={p.label}
              detail={p.nickname}
              onPress={() => {
                onChange(p.label, p.point);
                setMapOpen(false);
                Keyboard.dismiss();
                setOpen(false);
              }}
            />
          ))}
        </LoadState>
      )}
    </View>
  );
}

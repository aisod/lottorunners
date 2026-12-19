import { usePrompt } from "../ui/feedback/Prompt";
import { Map } from "./Map";
import { useState } from "react";
import { Page, Field, ErrorText, useAction } from "../ui/Forms";
import { Button, Card, ListRow } from "../ui";
import { LoadState } from "../ui/LoadState";
import { useStore } from "../store";
import type { SavedPlace } from "../workspace-data";
export function SavedPlaces() {
  const { prompt, promptView } = usePrompt();
  const { saved, savePlace, deletePlace, stops, home } = useStore();
  const [form, setForm] = useState<{
    id?: string;
    name: string;
    address: string;
    lat: string;
    lng: string;
  } | null>(null);
  const [showMap, setShowMap] = useState(false);
  function edit(p?: SavedPlace) {
    if (busy) return;
    clearError();
    setShowMap(false);
    const stop = p ?? stops.destination ?? stops.pickup;
    setForm({
      id: p?.id,
      name: p?.nickname ?? "",
      address: stop?.label ?? "",
      lat: stop ? String(stop.point.lat) : "",
      lng: stop ? String(stop.point.lng) : "",
    });
  }
  const { run, busy, error, clearError } = useAction(async (remove?: string) => {
    if (remove) {
      await deletePlace(remove);
      setForm(null);
      return;
    }
    if (!form) return;
    if (!form.lat.trim() || !form.lng.trim())
      throw Error("Enter both coordinates or choose a pin on the home map.");
    await savePlace(
      {
        nickname: form.name,
        label: form.address,
        point: { lat: Number(form.lat), lng: Number(form.lng) },
      },
      form.id,
    );
    setForm(null);
  }, "Could not update saved places.");
  return (
    <>
      {promptView}
      <LoadState state={saved} empty={!saved.data.length && "No saved places yet."}>
        {saved.data.map((p) => (
          <ListRow
            key={p.id}
            icon="location-outline"
            title={p.nickname}
            subtitle={p.label}
            onPress={() => edit(p)}
          />
        ))}
      </LoadState>
      {!saved.loading && !saved.error && !form && (
        <Button label="Add a place" onPress={() => edit()} />
      )}
      {form && (
        <Card variant="tinted">
          {(["name", "address", "lat", "lng"] as const).map((field, i) => (
            <Field
              key={field}
              label={["Label", "Address", "Latitude", "Longitude"][i]}
              editable={!busy}
              keyboardType={i > 1 ? "numbers-and-punctuation" : "default"}
              value={form[field]}
              onChangeText={(v) => {
                clearError();
                setForm({ ...form, [field]: v });
              }}
            />
          ))}
          <Button
            variant="subtle"
            label={showMap ? "Hide map" : "Choose coordinates on map"}
            disabled={busy}
            onPress={() => setShowMap(!showMap)}
          />
          {showMap && (
            <Map
              center={home.point}
              runners={[]}
              onPick={(point) => {
                clearError();
                setForm({ ...form, lat: String(point.lat), lng: String(point.lng) });
                setShowMap(false);
              }}
            />
          )}
          <ErrorText message={error} />
          <Button label="Save place" disabled={busy} onPress={() => run()} />
          {form.id && (
            <Button
              variant="danger"
              label="Remove place"
              disabled={busy}
              onPress={() =>
                prompt("Remove saved place?", form.name, [
                  { text: "Keep place", style: "cancel" },
                  { text: "Remove", style: "destructive", onPress: () => run(form.id) },
                ])
              }
            />
          )}
          <Button variant="subtle" label="Cancel" disabled={busy} onPress={() => setForm(null)} />
        </Card>
      )}
    </>
  );
}

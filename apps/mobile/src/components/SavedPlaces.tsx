import { useState } from "react";
import { Page, Field, ErrorText, useAction } from "../ui/Forms";
import { Button, Card, ListRow } from "../ui";
import { LoadState } from "../ui/LoadState";
import { useStore } from "../store";
import type { SavedPlace } from "../workspace-data";
export function SavedPlaces() {
  const { saved, savePlace, deletePlace, stops } = useStore();
  const [form, setForm] = useState<{
    id?: string;
    name: string;
    address: string;
    lat: string;
    lng: string;
  } | null>(null);
  function edit(p?: SavedPlace) {
    const stop = p ?? stops.destination ?? stops.pickup;
    setForm({
      id: p?.id,
      name: p?.nickname ?? "",
      address: stop?.label ?? "",
      lat: stop ? String(stop.point.lat) : "",
      lng: stop ? String(stop.point.lng) : "",
    });
  }
  const { run, busy, error } = useAction(async (remove?: string) => {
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
              value={form[field]}
              onChangeText={(v) => setForm({ ...form, [field]: v })}
            />
          ))}
          <Button label="Save place" disabled={busy} onPress={() => run()} />
          {form.id && (
            <Button
              variant="danger"
              label="Remove place"
              disabled={busy}
              onPress={() => run(form.id)}
            />
          )}
          <Button variant="subtle" label="Cancel" disabled={busy} onPress={() => setForm(null)} />
        </Card>
      )}
      <ErrorText message={error} />
    </>
  );
}

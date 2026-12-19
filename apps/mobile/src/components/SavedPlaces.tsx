import { usePrompt } from "../ui/feedback/Prompt";
import { BusinessAddress } from "./BusinessAddress";
import { useState } from "react";
import { Page, Field, ErrorText, useAction } from "../ui/Forms";
import { Button, Card, ListRow } from "../ui";
import { LoadState } from "../ui/LoadState";
import { useStore } from "../store";
import type { SavedPlace } from "../workspace-data";
type PlaceDraft = { id?: string; name: string; address: string; lat: string; lng: string };
let placeDraft: PlaceDraft | null = null;
export function SavedPlaces() {
  const { prompt, promptView } = usePrompt();
  const { saved, savePlace, deletePlace, stops } = useStore();
  const [form, updateForm] = useState<PlaceDraft | null>(placeDraft);
  function setForm(next: PlaceDraft | null) { placeDraft = next; updateForm(next); }
  function edit(p?: SavedPlace) {
    if (busy) return;
    clearError();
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
      throw Error("Choose an address or a pin on the map.");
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
          <Field label="Label" value={form.name} editable={!busy} onChangeText={(name) => setForm({ ...form, name })} />
          <BusinessAddress label="Address" value={form.address}
            point={form.lat && form.lng ? { lat: Number(form.lat), lng: Number(form.lng) } : undefined}
            onChange={(address, point) => {
              clearError();
              setForm({ ...form, address, lat: point ? String(point.lat) : "", lng: point ? String(point.lng) : "" });
            }} />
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

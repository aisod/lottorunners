import type { MapPoint } from "../../src/data";
import { useRef, useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field, ErrorText } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { BusinessAddress } from "../../src/components/BusinessAddress";
import { canPickOnMap } from "../../src/components/Map";
import { resolveDispatchAddresses } from "../../src/dispatch-addresses";
export default function BulkRequest() {
  const s = useStore();
  const b = s.batch;
  const [showErrors, setShowErrors] = useState(false);
  const rows = b.stops;
  const nextId = useRef(0);
  const stopIds = useRef<number[]>([]);
  while (stopIds.current.length < rows.length) stopIds.current.push(nextId.current++);
  const addresses = showErrors ? resolveDispatchAddresses(b, s.places, canPickOnMap) : undefined;
  function edit(index: number, field: "address" | "notes", text: string, point?: MapPoint) {
    s.updateBatch({
      stops: rows.map((r, i) =>
        i === index ? { ...r, [field]: text, point: field === "address" ? point : r.point } : r,
      ),
    });
  }
  function review() {
    const resolved = addresses ?? resolveDispatchAddresses(b, s.places, canPickOnMap);
    if ("error" in resolved) {
      setShowErrors(true);
      return;
    }
    s.updateBatch({
      name: b.name.trim() || "Business batch",
      pickupPoint: resolved.pickup.point,
      stops: rows.map((row, index) => ({ ...row, point: resolved.stops[index].point })),
    });
    router.push("/business/bulk-review");
  }
  return (
    <Page step="Bulk dispatch · 1 of 2" title="Bulk request">
      <Title>Choose service type</Title>
      {(["errand", "delivery", "truck"] as const).map((service) => (
        <Choice
          key={service}
          label={s.services[service].label}
          selected={b.service === service}
          onPress={() => s.updateBatch({ service })}
        />
      ))}
      <BusinessAddress
        label="Pickup origin"
        value={b.pickup}
        point={b.pickupPoint}
        onChange={(pickup, pickupPoint) => s.updateBatch({ pickup, pickupPoint })}
      />
      <Body muted>
        {canPickOnMap
          ? "Choose a saved address or map pin for the pickup and each stop."
          : "Choose a saved address for the pickup and each stop."}
      </Body>
      <Choice label="Paste CSV stops" onPress={() => router.push("/business/bulk-import")} />
      <Title>Stops builder</Title>
      <Field label="Batch name" value={b.name} onChangeText={(name) => s.updateBatch({ name })} />
      {rows.map((r, i) => (
        <Card key={stopIds.current[i]}>
          <BusinessAddress
            label={"Stop " + (i + 1)}
            value={r.address}
            point={r.point}
            onChange={(text, point) => edit(i, "address", text, point)}
          />
          <Field label="Notes" value={r.notes} onChangeText={(text) => edit(i, "notes", text)} />
          {rows.length > 1 && (
            <Button
              label="Remove stop"
              onPress={() => {
                stopIds.current.splice(i, 1);
                s.updateBatch({ stops: rows.filter((_, n) => n !== i) });
              }}
            />
          )}
        </Card>
      ))}
      <Button
        disabled={rows.length >= 500}
        label="Add stop"
        onPress={() => s.updateBatch({ stops: [...rows, { address: "", notes: "" }] })}
      />
      <Title>Dispatch options</Title>
      <Body>Standard dispatch</Body>
      {["Team assignment", "Express", "Schedule recurring request"].map((label) => (
        <Body key={label}>{label} · Not available yet</Body>
      ))}
      <Card>
        <Title>Request summary</Title>
        <Body>Stops entered · {rows.filter((r) => r.address.trim()).length}</Body>
        <Body>
          Starting fare · N${" "}
          {(rows.filter((r) => r.address.trim()).length * s.rates[b.service][0]).toFixed(2)}
        </Body>
        <Body>Final fare per stop is calculated at dispatch from distance.</Body>
      </Card>
      <ErrorText message={addresses && "error" in addresses ? addresses.error : ""} />
      <Button label="Continue to review" onPress={review} />
      <Button variant="secondary" label="Cancel" onPress={() => router.dismissTo("/")} />
    </Page>
  );
}

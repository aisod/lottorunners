import type { MapPoint } from "../../src/data";
import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field, ErrorText } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { BusinessAddress } from "../../src/components/BusinessAddress";
export default function BulkRequest() {
  const s = useStore();
  const b = s.batch;
  const [error, setError] = useState("");
  const rows = b.stops;
  function edit(index: number, field: "address" | "notes", text: string, point?: MapPoint) {
    s.updateBatch({
      stops: rows.map((r, i) =>
        i === index ? { ...r, [field]: text, point: field === "address" ? point : r.point } : r,
      ),
    });
  }
  function review() {
    const valid = rows.filter((r) => r.address.trim().length >= 3);
    if (!b.pickup.trim()) return setError("Enter a pickup / dispatch origin address.");
    if (!valid.length || valid.length !== rows.length)
      return setError("Enter a full address for every stop or remove the unused row.");
    s.updateBatch({ name: b.name.trim() || "Business batch", stops: valid });
    router.push("/business/bulk-review");
  }
  return (
    <Page step="Bulk dispatch · 1 of 3" title="Bulk request">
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
      <Body muted>Choose a saved address or pin each stop on the map.</Body>
      <Choice label="Paste CSV stops" onPress={() => router.push("/business/bulk-import")} />
      <Title>Stops builder</Title>
      <Field label="Batch name" value={b.name} onChangeText={(name) => s.updateBatch({ name })} />
      {rows.map((r, i) => (
        <Card key={i}>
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
              onPress={() => s.updateBatch({ stops: rows.filter((_, n) => n !== i) })}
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
      <ErrorText message={error} />
      <Button label="Continue to review" onPress={review} />
      <Button label="Cancel" onPress={() => router.replace("/business/dashboard")} />
    </Page>
  );
}

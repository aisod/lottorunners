import { useState, useRef } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, ErrorText } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { BusinessAddress } from "../../src/components/BusinessAddress";
import { legDistance } from "../../src/business";
export default function BulkReview() {
  const s = useStore();
  const b = s.batch;
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const rows = b.stops.filter((r) => r.address.trim());
  function locate(text: string) {
    return (
      s.places.find((p) => p.label.toLowerCase() === text.trim().toLowerCase()) ??
      s.places.find(
        (p) => text.trim().length >= 3 && p.label.toLowerCase().includes(text.trim().toLowerCase()),
      )
    );
  }
  async function submit() {
    if (submitting.current) return;
    const pickup = locate(b.pickup);
    if (!pickup) return setError("Choose a mock pickup address from search.");
    if (!rows.length) return setError("Draft expired. Go back and enter your stops again.");
    let from = pickup;
    let fare = 0;
    const routeStops: (typeof pickup)[] = [];
    let distanceKm = 0;
    let etaMin = 0;
    const [base, rate] = s.businessRates[b.service];
    for (const [i, row] of rows.entries()) {
      const stop = locate(row.address);
      if (!stop)
        return setError("Stop " + (i + 1) + ": choose a mock address in the stops builder.");
      routeStops.push(stop);
      const km = legDistance(from.point, stop.point);
      distanceKm += km;
      etaMin += { truck: 12, errand: 4, delivery: 3 }[b.service] + Math.round(km * 2);
      fare += Math.round(base + rate * Math.max(0.5, km));
      from = stop;
    }
    submitting.current = true;
    const id = s.bookJob({
      service: b.service,
      customer: s.user.email,
      from: pickup.label,
      to: routeStops[0].label,
      stops: { pickup, destination: routeStops[0] },
      routeStops,
      etaMin,
      distanceKm,
      fareNad: fare,
      batch: b.name,
      dropoffs: rows.map((r) => r.address),
      stopNotes: rows.map((r) => r.notes),
    });
    if (!(await s.waitForBooking(id))) {
      submitting.current = false;
      return setError("Could not save this batch. Try again.");
    }
    s.resetBatch();
    router.replace("/business/dashboard");
  }
  return (
    <Page title="Review bulk request">
      <Title>{b.name}</Title>
      {rows.map((r, i) => (
        <Card key={i}>
          <Body>
            Stop {i + 1} · {r.address}
          </Body>
          <Body>{r.notes}</Body>
        </Card>
      ))}
      <Title>Dispatch summary</Title>
      <Body>One marketplace job for the whole batch. Runners complete stops in order.</Body>
      <Body>Service · {s.services[b.service].label}</Body>
      <BusinessAddress
        label="Pickup origin (required)"
        value={b.pickup}
        onChange={(pickup) => s.updateBatch({ pickup })}
      />
      <Body>Input source · {b.imported ? "Spreadsheet" : "Manual entry"}</Body>
      <Body>Stops in batch · {rows.length}</Body>
      <ErrorText message={error} />
      <Button label="Edit stops" onPress={() => router.replace("/business/bulk-request")} />
      <Button label="Submit batch" onPress={submit} />
    </Page>
  );
}

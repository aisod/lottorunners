import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, ErrorText, useAction } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { BusinessAddress } from "../../src/components/BusinessAddress";
import { canPickOnMap } from "../../src/components/Map";
import { legDistance } from "../../src/business";
import { resolveDispatchAddresses } from "../../src/dispatch-addresses";
export default function BulkReview() {
  const s = useStore();
  const b = s.batch;

  const rows = b.stops.filter((r) => r.address.trim());
  const addresses = resolveDispatchAddresses(b, s.places, canPickOnMap);
  function buildDraft({ pickup, stops: routeStops }: Exclude<typeof addresses, { error: string }>) {
    let from = pickup;
    let fare = 0;
    let distanceKm = 0;
    let etaMin = 0;
    const [base, rate] = s.rates[b.service];
    for (const stop of routeStops) {
      const km = legDistance(from.point, stop.point);
      distanceKm += km;
      etaMin += s.eta[b.service] + Math.round(km * 2);
      fare += Math.round(base + rate * Math.max(0.5, km));
      from = stop;
    }

    return {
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
    };
  }
  const draft = "error" in addresses ? undefined : buildDraft(addresses);
  const validation = "error" in addresses ? addresses.error : "";
  const {
    run: submit,
    busy,
    error,
  } = useAction(async () => {
    if (!draft) throw Error(validation);
    const id = s.bookJob(draft);
    if (!(await s.waitForBooking(id))) {
      throw new Error("Could not save this batch. Try again.");
    }
    s.resetBatch();
    router.replace({ pathname: "/business/dispatch-detail", params: { id, submitted: "1" } });
  }, "Could not save this batch.");
  return (
    <Page step="Bulk dispatch · 2 of 2" title="Review bulk request">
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
        point={b.pickupPoint}
        onChange={(pickup, pickupPoint) => s.updateBatch({ pickup, pickupPoint })}
      />
      <Body>Started from {b.imported ? "a spreadsheet" : "manual entry"}</Body>
      <Body>Stops in batch · {rows.length}</Body>
      {draft && <Body>Estimated batch fare · N$ {draft.fareNad.toFixed(2)}</Body>}
      <ErrorText message={validation} />
      <ErrorText message={error} />
      <Button
        disabled={busy}
        label="Edit stops"
        onPress={() => router.dismissTo("/business/bulk-request")}
      />
      <Button
        disabled={!draft || busy}
        label={busy ? "Submitting…" : "Submit batch"}
        onPress={submit}
      />
    </Page>
  );
}

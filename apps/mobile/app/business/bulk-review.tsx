import type { MapPoint, Stop } from "../../src/data";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, ErrorText, useAction } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { LoadState } from "../../src/ui/LoadState";
import { BusinessAddress } from "../../src/components/BusinessAddress";
import { legDistance } from "../../src/business";
export default function BulkReview() {
  const s = useStore();
  const b = s.batch;

  const rows = b.stops.filter((r) => r.address.trim());
  function locate(text: string, point?: MapPoint): Stop | undefined {
    if (point) return { label: text.trim(), point };
    return s.places.find((p) => p.label.toLowerCase() === text.trim().toLowerCase());
  }
  function buildDraft() {
    const pickup = locate(b.pickup, b.pickupPoint);
    if (!pickup) throw new Error("Choose a saved pickup address or pin it on the map.");
    if (!rows.length) throw new Error("Draft expired. Go back and enter your stops again.");
    let from = pickup;
    let fare = 0;
    const routeStops: (typeof pickup)[] = [];
    let distanceKm = 0;
    let etaMin = 0;
    const [base, rate] = s.rates[b.service];
    for (const [i, row] of rows.entries()) {
      const stop = locate(row.address, row.point);
      if (!stop)
        throw new Error("Stop " + (i + 1) + ": edit stops and choose an address or map pin.");
      routeStops.push(stop);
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
  let draft: ReturnType<typeof buildDraft> | undefined;
  let validation = "";
  try {
    draft = buildDraft();
  } catch (cause) {
    validation = cause instanceof Error ? cause.message : "Check dispatch addresses.";
  }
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
    router.dismissTo("/");
  }, "Could not save this batch.");
  return (
    <Page step="Bulk dispatch · 3 of 3" title="Review bulk request">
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
      <Body>Input source · {b.imported ? "Spreadsheet" : "Manual entry"}</Body>
      <Body>Stops in batch · {rows.length}</Body>
      {draft && <Body>Estimated batch fare · N$ {draft.fareNad.toFixed(2)}</Body>}
      <LoadState state={s.saved}>
        <ErrorText message={validation} />
      </LoadState>
      <ErrorText message={error} />
      <Button
        disabled={busy}
        label="Edit stops"
        onPress={() => router.replace("/business/bulk-request")}
      />
      <Button
        disabled={!draft || busy}
        label={busy ? "Submitting…" : "Submit batch"}
        onPress={submit}
      />
    </Page>
  );
}

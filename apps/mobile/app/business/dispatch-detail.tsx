import { router, useLocalSearchParams } from "expo-router";
import { findBusinessDispatch } from "../../src/business";
import { CancelBooking } from "../../src/components/CancelBooking";
import { dispatchStops } from "../../src/dispatch-stops";
import { Map } from "../../src/components/Map";
import { useStore } from "../../src/store";
import { Body, Button, Card, StatusPill, Title } from "../../src/ui";
import { Page } from "../../src/ui/Forms";

export default function DispatchDetail() {
  const { id, submitted } = useLocalSearchParams<{ id: string; submitted?: string }>();
  const store = useStore();
  const job = store.role === "business" ? findBusinessDispatch(store.jobs, id, store.user.email) : undefined;
  return (
    <Page title="Dispatch details">
      {job ? (
        <>
          <Card>
            {submitted === "1" && <Body>Dispatch submitted.</Body>}
            <Title>{job.batch}</Title>
            <Body selectable>Booking reference {job.id}</Body>
            <StatusPill status={job.status} />
            <Body>Pickup · {job.from}</Body>
            <Body>Destination · {job.to}</Body>
            <Body>Estimated fare · N$ {job.fareNad.toFixed(2)}</Body>
          </Card>
          {dispatchStops(job).length > 1 && (
            <Card>
              <Title>Stops</Title>
              {dispatchStops(job).map((stop) => (
                <Body key={stop.number}>
                  Stop {stop.number} · {stop.address}
                  {stop.notes ? " (" + stop.notes + ")" : ""}
                </Body>
              ))}
            </Card>
          )}
          {job.stops?.pickup && (
            <Map
              center={job.stops.pickup.point}
              destination={job.stops.destination?.point}
              runners={job.runner ? store.locationFor(job.id, job.runner, job.acceptedAt ?? job.createdAt) : []}
            />
          )}
          {job.runner && <Body>Assigned runner · {job.runnerName || job.runner}</Body>}
          {(job.status === "pending" || job.status === "accepted") && (
            <CancelBooking id={job.id} destination={job.to} />
          )}
        </>
      ) : (
        <Body>Dispatch unavailable. Return to the dashboard and try again.</Body>
      )}
      <Button label="Business dashboard" variant="secondary" onPress={() => router.dismissTo("/")} />
    </Page>
  );
}

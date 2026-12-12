import { useState, useRef } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field, ErrorText } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { bookingQuote } from "../../src/quote";
export default function ReviewSchedule() {
  const s = useStore();
  const [later, setLater] = useState(false);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const [date, setDate] = useState(() =>
    [
      tomorrow.getFullYear(),
      String(tomorrow.getMonth() + 1).padStart(2, "0"),
      String(tomorrow.getDate()).padStart(2, "0"),
    ].join("-"),
  );
  const [time, setTime] = useState(
    () => String((new Date().getHours() + 1) % 24).padStart(2, "0") + ":00",
  );
  const [error, setError] = useState("");
  const busy = useRef(false);
  const service = s.selectedService;
  const d = s.details;
  const q = bookingQuote(service, s.stops, s.errand, d, s.truck.base, s.rates, s.helperFee);
  const variant =
    service === "ride"
      ? s.ride.label
      : service === "truck"
        ? s.truck.label
        : service === "errand"
          ? s.errand.label
          : d.packageSize;
  async function confirm() {
    if (busy.current) return;
    if (!service) return setError("Select a service to continue.");
    if (!s.stops.pickup || !s.stops.destination)
      return setError("Pickup and drop-off addresses are required.");
    if (service === "delivery" && !d.instructions.trim())
      return setError("Add parcel or delivery instructions.");
    if (service === "truck" && !d.movingNotes.trim())
      return setError("Describe what you are moving.");
    if (
      service === "errand" &&
      ((!d.task.trim() && !d.storePreference.trim()) ||
        (s.errand.id === "personal_shopper" && !(Number(d.budget) > 0)) ||
        (s.errand.id === "queue_sitting" && !(Number(d.duration) > 0)))
    )
      return setError("Complete your errand details.");
    const at = new Date(date + "T" + time + ":00");
    if (
      later &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
        !Number.isFinite(at.getTime()) ||
        at.getDate() !== Number(date.slice(-2)) ||
        at.getTime() <= Date.now())
    )
      return setError("Choose a future date and time.");
    if (
      s.jobs.some(
        (j) =>
          j.customer === s.user.email &&
          (!j.scheduledAt || j.scheduledAt <= Date.now() || j.status !== "pending") &&
          j.status !== "completed" &&
          j.status !== "cancelled",
      )
    )
      return setError(
        "You already have an active trip. Please wait until it is completed or cancelled before requesting another trip.",
      );
    busy.current = true;
    const id = s.bookJob({
      service,
      from: s.stops.pickup.label,
      to: s.stops.destination.label,
      stops: s.stops,
      variant,
      details: d,
      fareNad: q.total,
      distanceKm: q.distance,
      etaMin: Math.max(
        2,
        Math.round({ ride: 5, delivery: 3, truck: 12, errand: 4 }[service] + q.distance * 1.6),
      ),
      customer: s.user.email,
      scheduledAt: later ? at.getTime() : undefined,
    });
    if (!(await s.waitForBooking(id))) {
      busy.current = false;
      return setError("Could not save your booking. Try again.");
    }
    router.replace({
      pathname: later ? "/customer/scheduled-booking" : "/customer/matching-runner",
      params: { id },
    });
  }
  return (
    <Page title={service ? s.services[service].label : "Review booking"}>
      <Title>Review your booking</Title>
      <Card>
        <Body>{variant}</Body>
        <Body>
          {service === "delivery"
            ? d.instructions
            : service === "truck"
              ? d.movingNotes
              : service === "errand"
                ? d.task
                : ""}
        </Body>
        <Body>Pick up · {s.stops.pickup?.label ?? "Pickup not set"}</Body>
        <Body>Destination · {s.stops.destination?.label ?? "Destination not set"}</Body>
      </Card>
      <Title>Schedule for</Title>
      <Body>When should we send a runner?</Body>
      <Choice
        label="Now"
        detail="Priority dispatch"
        selected={!later}
        onPress={() => setLater(false)}
      />
      <Choice
        label="Later"
        detail="Select date and time"
        selected={later}
        onPress={() => setLater(true)}
      />
      {later && (
        <Card>
          <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} />
          <Field label="Time (HH:mm)" value={time} onChangeText={setTime} />
        </Card>
      )}
      <Card>
        <Title>Fare breakdown</Title>
        <Body>Base fare · N$ {q.base.toFixed(2)}</Body>
        <Body>
          Distance ({q.distance.toFixed(1)} km) · N$ {q.distanceFee.toFixed(2)}
        </Body>
        <Body>Platform fee · N$ 5.00</Body>
        <Title>Total · N$ {q.total.toFixed(2)}</Title>
      </Card>
      <Choice
        label="Wallet"
        detail="Payment placeholder · no charge"
        onPress={() => router.push("/customer/payments")}
      />
      <ErrorText message={error} />
      <Button label="Confirm & Request Runner" onPress={confirm} />
    </Page>
  );
}

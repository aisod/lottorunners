import type { NavigationProp } from "@react-navigation/native";
import { PhotoPreview } from "../../src/components/PrivatePhoto";
import { EMPTY_DETAILS, isShoppingErrand } from "../../src/data";
import { FareBar, FareCard } from "../../src/ui/Fare";
import { useState, useRef } from "react";
import { Redirect, router, useNavigation } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, ErrorText } from "../../src/ui/Forms";
import { scheduleDates, scheduleTimes } from "../../src/schedule-options";
import { ScrollView } from "react-native";
import { Button, SectionTitle, Body, Card } from "../../src/ui";
import { RouteStops } from "../../src/components/RouteStops";
import { FareChanged } from "../../src/booking-submit";
import { toUserMessage } from "../../src/errors";
import { ConfirmSheet } from "../../src/ui/feedback/Sheets";
import { useBookingQuote } from "../../src/quote";
export default function ReviewSchedule() {
  const s = useStore();
  const navigation =
    useNavigation<
      NavigationProp<{ "scheduled-booking": { id: string }; "matching-runner": { id: string } }>
    >();
  const [later, setLater] = useState(false);
  const [dateOffset, setDateOffset] = useState(0);
  const [choosingTime, setChoosingTime] = useState(false);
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
  const bookingId = useRef("job-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
  const [serverFare, setServerFare] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingRoute, setEditingRoute] = useState(false);
  const service = s.selectedService;
  const shopping = service === "errand" && isShoppingErrand(s.errand.id);
  const d = s.details;
  const q = useBookingQuote(service);
  const variant =
    service === "ride"
      ? s.ride.label
      : service === "truck"
        ? s.truck.label
        : service === "errand"
          ? s.errand.label
          : d.packageSize;
  async function confirm(confirmedFare?: number) {
    if (busy.current) return;
    if (!service) return setError("Select a service to continue.");
    if (!s.stops.pickup || !s.stops.destination)
      return setError("Pickup and drop-off addresses are required.");
    if (service !== "errand" && q.distance <= 0.05)
      return setError("Pickup and destination must be more than 50 metres apart.");
    if (service === "delivery" && !d.instructions.trim())
      return setError("Add parcel or delivery instructions.");
    if (service === "truck" && !d.movingNotes.trim())
      return setError("Describe what you are moving.");
    if (
      service === "errand" &&
      ((!d.task.trim() && !(shopping && d.storePreference.trim())) ||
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
    setSaving(true);
    setError("");
    try {
      const id = await s.bookJob({
        service,
        from: s.stops.pickup.label,
        to: s.stops.destination.label,
        stops: s.stops,
        variant,
        details: d,
        fareNad: q.total,
        distanceKm: q.distance,
        etaMin: Math.max(2, Math.round(s.eta[service] + q.distance * 1.6)),
        customer: s.user.email,
        scheduledAt: later ? at.getTime() : undefined,
      }, bookingId.current, confirmedFare);
      s.updateDetails(EMPTY_DETAILS);
      navigation.reset({
        index: 0,
        routes: [{ name: later ? "scheduled-booking" : "matching-runner", params: { id } }],
      });
    } catch (error) {
      if (error instanceof FareChanged) setServerFare(error.fare);
      else setError(toUserMessage(error));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  if (!service) return <Redirect href="/" />;
  const instructions =
    service === "delivery"
      ? d.instructions
      : service === "truck"
        ? d.movingNotes
        : service === "errand"
          ? d.task || (shopping ? d.storePreference : "")
          : "";
  return (
    <Page
      title="Review booking"
      step={service === "errand" || service === "truck" ? "Step 3 of 3" : "Step 2 of 2"}
      footer={
        <>
          <ErrorText message={error.startsWith("Choose a future") ? "" : error} />
          <Body>Payment ? Cash</Body>
          <FareBar
            amount={q.hasRoute ? q.total : q.base}
            disabled={saving || !q.hasRoute}
            caption={q.hasRoute ? "Estimated fare" : "Starting fare"}
            label={saving ? "Saving booking…" : error ? "Try again" : later ? "Schedule booking" : "Request runner"}
            onPress={() => void confirm()}
          />
        </>
      }
    >
      <ConfirmSheet visible={serverFare !== null} title="Fare changed" body={"The server fare is N$" + (serverFare ?? 0).toFixed(2) + ". Confirm to continue."} onClose={() => setServerFare(null)} primary={{ label: "Confirm fare", onPress: () => { const fare = serverFare; setServerFare(null); if (fare !== null) void confirm(fare); } }} secondary={{ label: "Cancel", onPress: () => setServerFare(null) }} />
      <Card>
        <SectionTitle>{variant}</SectionTitle>
        {service === "truck" &&
          d.cargoPhotos.map((path, i) => (
            <PhotoPreview key={path} path={path} label={"Cargo photo " + (i + 1)} />
          ))}
        {!!instructions && <Body>{instructions}</Body>}
        {editingRoute ? (
          <RouteStops
            stops={s.stops}
            onChange={s.setStops}
            pickupLabel={shopping ? "Shop or pharmacy" : "Pick up"}
            destinationLabel={shopping ? "Deliver to" : "Destination"}
          />
        ) : (
          <>
            <Body>{shopping ? "Shop or pharmacy" : "Pick up"} · {s.stops.pickup?.label ?? "Pickup not set"}</Body>
            <Body>{shopping ? "Deliver to" : "Destination"} · {s.stops.destination?.label ?? "Destination not set"}</Body>
          </>
        )}
        <Button
          variant="subtle"
          disabled={saving}
          label={editingRoute ? "Close route editor" : "Edit route"}
          onPress={() => setEditingRoute(!editingRoute)}
        />
        {!q.hasRoute && <Body muted>Set both stops to confirm your booking.</Body>}
      </Card>
      <SectionTitle>When do you need a runner?</SectionTitle>
      <Choice
        label="Now"
        detail="Request a runner now"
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
          <Body>Choose a date</Body>
          {scheduleDates(new Date(), dateOffset, 7).map((option) => (
            <Choice
              key={option}
              label={new Date(option + "T12:00:00").toLocaleDateString("en-GB", {
                weekday: "short", day: "numeric", month: "short", year: "numeric",
              })}
              selected={date === option}
              onPress={() => setDate(option)}
            />
          ))}
          <Button label="Previous week" variant="subtle" disabled={dateOffset === 0} onPress={() => setDateOffset(Math.max(0, dateOffset - 7))} />
          <Button label="Next week" variant="subtle" onPress={() => setDateOffset(dateOffset + 7)} />
          <Button label={"Time: " + time} variant="secondary" onPress={() => setChoosingTime(!choosingTime)} />
          {choosingTime && (
            <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled>
              {scheduleTimes().map((option) => (
                <Choice key={option} label={option} selected={time === option} onPress={() => { setTime(option); setChoosingTime(false); }} />
              ))}
            </ScrollView>
          )}
          <ErrorText message={error.startsWith("Choose a future") ? error : ""} />
        </Card>
      )}
      {q.hasRoute && (
        <FareCard
          base={q.base}
          total={q.total}
          distance={q.distance}
          distanceFee={q.distanceFee}
          minimumApplied={q.minimumApplied}
          extra={q.extra}
        />
      )}
      <Choice
        label="View payment history"
        detail="You won’t be charged in the app."
        onPress={() => router.push("/customer/payments")}
      />
    </Page>
  );
}

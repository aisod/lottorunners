import { Map } from "../../src/components/Map";
import { StatusPill, Sheet } from "../../src/ui";
import { LoadState } from "../../src/ui/LoadState";
import { Redirect, router } from "expo-router";
import { CancelBooking } from "../../src/components/CancelBooking";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Button, Body, SectionTitle } from "../../src/ui";
import { useCustomerJob } from "../../src/customer-job";
import { ActivityIndicator } from "react-native";
export default function MatchingRunner() {
  const s = useStore();
  const job = useCustomerJob();
  if (!job || job.status === "cancelled") return <Redirect href="/activity" />;
  if (job.status !== "pending")
    return <Redirect href={{ pathname: "/customer/live-job-tracking", params: { id: job.id } }} />;
  return (
    <Page title="Finding your runner">
      <Map
        center={job.stops?.pickup?.point ?? s.home.point}
        runners={s.nearbyRunners}
        destination={job.stops?.destination?.point}
      />
      <Sheet>
        <ActivityIndicator />
        <StatusPill status={job.status} />
        <LoadState state={s.locationState} />
        <SectionTitle>Waiting for a runner</SectionTitle>
        <Body muted selectable>
          Booking reference {job.id}
        </Body>
        <Body>
          {job.from} → {job.to}
        </Body>
        <Body muted>
          Your booking will update when a runner accepts. You can reopen it from Activity.
        </Body>
        <Button label="View my bookings" onPress={() => router.navigate("/activity")} />
        <CancelBooking id={job.id} destination={job.to} />
      </Sheet>
    </Page>
  );
}

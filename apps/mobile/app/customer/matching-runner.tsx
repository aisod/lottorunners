import { Map } from "../../src/components/Map";
import { StatusPill, Sheet } from "../../src/ui";
import { LoadState } from "../../src/ui/LoadState";
import { Redirect } from "expo-router";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Button, Body } from "../../src/ui";
import { useCustomerJob } from "../../src/customer-job";
import { ActivityIndicator } from "react-native";
export default function MatchingRunner() {
  const s = useStore();
  const job = useCustomerJob();
  if (!job || job.status === "cancelled") return <Redirect href="/" />;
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
        <Body>Scanning Windhoek for nearby runners…</Body>
        <Body>Your request is live for approved runners.</Body>
        <Button label="Cancel request" onPress={() => s.cancelJob(job.id)} />
      </Sheet>
    </Page>
  );
}

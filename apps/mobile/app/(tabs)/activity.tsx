import { PhotoPreview } from "../../src/components/PrivatePhoto";
import { formatLocalDate } from "../../src/format-date";
import { EmptyState, SectionTitle, Card, StatusPill, ListRow } from "../../src/ui";
import { JobCard } from "../../src/components/JobCard";
import { EMPTY_DETAILS, type Job } from "../../src/data";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Body, Screen, Button } from "../../src/ui";
import { Page } from "../../src/ui/Forms";

function CustomerActivity({ jobs }: { jobs: Job[] }) {
  const { services, setStops, selectService, updateDetails } = useStore();
  const history = jobs.filter((j) => j.status === "completed" || j.status === "cancelled");
  const active = jobs.filter((j) => j.status !== "completed" && j.status !== "cancelled");
  return (
    <Page title="Your bookings">
      {jobs.length === 0 && (
        <EmptyState
          icon="navigate-outline"
          message="Your bookings will appear here."
          action={<Button label="Book a service" onPress={() => router.navigate("/")} />}
        />
      )}
      {!!active.length && <SectionTitle>Current bookings</SectionTitle>}
      {active.map((job) => {
        const scheduled =
          job.status === "pending" && !!job.scheduledAt && job.scheduledAt > Date.now();
        return (
          <Card key={job.id} variant="tinted">
            <StatusPill status={job.status} />
            <ListRow
              title={job.variant || services[job.service].label}
              subtitle={job.from + " → " + job.to}
              value={"N$ " + job.fareNad.toFixed(2)}
            />
            <Body muted selectable>
              Booking reference {job.id}
            </Body>
            <Button
              forward
              label={scheduled ? "View schedule" : "Track booking"}
              onPress={() =>
                router.push({
                  pathname: scheduled
                    ? "/customer/scheduled-booking"
                    : "/customer/live-job-tracking",
                  params: { id: job.id },
                })
              }
            />
          </Card>
        );
      })}
      {!!history.length && <SectionTitle>Past bookings</SectionTitle>}
      {history.map((job) => {
        const date = job.completedAt ?? job.createdAt;
        return (
          <Card variant="tinted" key={job.id}>
            <StatusPill status={job.status} />
            <ListRow
              title={job.variant || services[job.service].label}
              subtitle={job.from + " → " + job.to}
              value={"N$ " + job.fareNad.toFixed(2)}
            />
            <Body muted selectable>
              Booking reference {job.id}
            </Body>
            {job.details?.cargoPhotos.map((path, i) => (
              <PhotoPreview key={path} path={path} label={"Cargo photo " + (i + 1)} />
            ))}
            {!!date && <Body muted>{formatLocalDate(new Date(date))}</Body>}
            {job.status === "completed" &&
              (job.rating ? (
                <Body>Your rating · {job.rating}/5</Body>
              ) : (
                <Button
                  variant="secondary"
                  label="Rate your runner"
                  onPress={() =>
                    router.push({ pathname: "/customer/rate-runner", params: { id: job.id } })
                  }
                />
              ))}
            {job.stops?.pickup && job.stops.destination && (
              <Button
                variant="subtle"
                label="Use this route"
                onPress={() => {
                  updateDetails(EMPTY_DETAILS);
                  setStops(job.stops!);
                  selectService(job.service);
                  router.navigate("/");
                }}
              />
            )}
          </Card>
        );
      })}
    </Page>
  );
}

export default function Activity() {
  const { jobs: allJobs, role, user } = useStore();
  if (role === "customer")
    return <CustomerActivity jobs={allJobs.filter((j) => !j.batch && j.customer === user.email)} />;
  const jobs = allJobs.filter((job) => {
    if (role === "business") return !!job.batch && job.customer === user.email;
    if (role === "runner") return job.runner === user.email;
    return true;
  });
  return (
    <Screen>
      {jobs.length === 0 ? <EmptyState message="No jobs yet." /> : null}
      {jobs.map((job) => (
        <JobCard key={job.id} job={job} />
      ))}
    </Screen>
  );
}

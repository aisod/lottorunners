import { JobCard } from "../../src/components/JobCard";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Body, Screen, Button } from "../../src/ui";
import { View } from "react-native";

export default function Activity() {
  const { jobs: allJobs, role, user } = useStore();
  const jobs = allJobs.filter((job) => {
    if (role === "customer") return !job.batch && (!job.customer || job.customer === user.email);
    if (role === "business") return !!job.batch && job.customer === user.email;
    if (role === "runner") return job.runner === user.email;
    return true;
  });
  return (
    <Screen>
      {jobs.length === 0 ? <Body muted>Nothing yet.</Body> : null}
      {jobs.map((job) => (
        <View key={job.id}>
          <JobCard job={job} />
          {role === "customer" && job.customer === user.email && job.status !== "cancelled" && (
            <Button
              label={job.scheduledAt && job.status === "pending" ? "View schedule" : "View job"}
              onPress={() =>
                router.push({
                  pathname:
                    job.scheduledAt && job.status === "pending"
                      ? "/customer/scheduled-booking"
                      : "/customer/live-job-tracking",
                  params: { id: job.id },
                })
              }
            />
          )}
        </View>
      ))}
    </Screen>
  );
}

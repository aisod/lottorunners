import { router } from "expo-router";
import { Page } from "../src/ui/Forms";
import { ListRow } from "../src/ui";
export default function Help() {
  return (
    <Page title="Help">
      <ListRow
        title="Find a booking"
        subtitle="View your jobs and tracking details"
        icon="location-outline"
        onPress={() => router.push("/activity")}
      />
      <ListRow
        title="Account and contact information"
        icon="person-outline"
        onPress={() => router.push("/profile")}
      />
    </Page>
  );
}

import { router } from "expo-router";
import { Page } from "../src/ui/Forms";
import { ListRow } from "../src/ui";
import { Linking } from "react-native";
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
        title="Email support"
        subtitle="support@lottoerunners.com"
        icon="mail-outline"
        onPress={() => void Linking.openURL("mailto:support@lottoerunners.com").catch(() => {})}
      />
    </Page>
  );
}

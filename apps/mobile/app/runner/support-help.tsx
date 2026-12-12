import { router } from "expo-router";
import { Page } from "../../src/ui/Forms";
import { ListRow } from "../../src/ui";
export default function Support() {
  return (
    <Page title="Runner support">
      <ListRow
        icon="help-circle-outline"
        title="Booking and account help"
        onPress={() => router.push("/help")}
      />
      <ListRow
        icon="document-outline"
        title="Review onboarding progress"
        onPress={() => router.push("/runner/onboarding/verification")}
      />
    </Page>
  );
}

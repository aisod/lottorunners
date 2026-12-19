import Constants from "expo-constants";
import { Text, View } from "react-native";
import { colors, fonts } from "../../src/ui/theme";
import { useStore } from "../../src/store";
import CustomerProfile from "../customer/profile";
import RunnerSettings from "../runner/settings";
import BusinessSettings from "../business/settings";
import { AccountActions } from "../../src/components/AccountActions";
import { Body, Card, Screen, Title } from "../../src/ui";

export default function Profile() {
  const { role, user } = useStore();
  const content =
    role === "customer" ? (
      <CustomerProfile />
    ) : role === "runner" ? (
      <RunnerSettings />
    ) : role === "business" ? (
      <BusinessSettings />
    ) : (
      <Screen>
        <Title>{user.name}</Title>
        <Card>
          <Body>{user.email}</Body>
          <Body>{user.phone}</Body>
          <Body muted>Role: {role}</Body>
        </Card>
        <AccountActions />
      </Screen>
    );
  const extra = Constants.expoConfig?.extra;
  return (
    <View style={{ flex: 1 }}>
      {content}
      <Text
        style={{ textAlign: "center", padding: 8, color: colors.body, fontFamily: fonts.regular }}
      >
        v{Constants.expoConfig?.version ?? "unknown"} ? {extra?.gitSha ?? "unknown"} ?{" "}
        {extra?.buildProfile ?? "unknown"} ? {extra?.supabaseHost ?? "unknown"}
      </Text>
    </View>
  );
}

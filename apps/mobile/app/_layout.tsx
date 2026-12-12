import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, View, Text, Button, Alert } from "react-native";
import { StoreProvider, useStore } from "../src/store";

function Navigator() {
  const { account, role, loadingJobs } = useStore();
  if (!account.ready || (account.signedIn && loadingJobs))
    return <ActivityIndicator accessibilityLabel="Loading account" />;
  if (account.failure)
    return (
      <View>
        <Text>{account.failure}</Text>
        <Button title="Retry" onPress={account.retry} />
        {account.session && (
          <Button
            title="Sign out"
            onPress={() => account.signOut().catch(() => Alert.alert("Could not sign out"))}
          />
        )}
      </View>
    );
  const signedIn = account.signedIn && !account.recovering;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="help" />
        <Stack.Screen name="notifications" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && role === "runner"}>
        <Stack.Screen name="runner" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && role === "business"}>
        <Stack.Screen name="business" />
      </Stack.Protected>
      <Stack.Screen name="customer" />
    </Stack>
  );
}
export default function RootLayout() {
  return (
    <StoreProvider>
      <StatusBar style="dark" />
      <Navigator />
    </StoreProvider>
  );
}

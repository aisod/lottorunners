import { AppState, Platform } from "react-native";

// Import only the local APIs. The Expo Go barrel also starts the remote push
// registration module, which reports errors on Android even without a token request.
async function localApi() {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return null;
  try {
    const [permissions, handler, scheduler] = await Promise.all([
      import("expo-notifications/build/NotificationPermissions"),
      import("expo-notifications/build/NotificationsHandler"),
      import("expo-notifications/build/scheduleNotificationAsync"),
    ]);
    handler.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: AppState.currentState === "active",
        shouldShowList: AppState.currentState === "active",
        shouldPlaySound: Platform.OS === "android" && AppState.currentState === "active",
        shouldSetBadge: false,
      }),
    });
    return { ...permissions, schedule: scheduler.default };
  } catch {
    return null;
  }
}
let api: ReturnType<typeof localApi> | undefined;
const channelId = "job-updates";
let channelReady = false;

export async function alertPermission(request = false) {
  const local = await (api ??= localApi());
  if (!local) return "unavailable";
  try {
    const current = await local.getPermissionsAsync();
    if ((request || current.granted) && Platform.OS === "android" && !channelReady) {
      const { default: setChannel } =
        await import("expo-notifications/build/setNotificationChannelAsync");
      const { AndroidImportance } =
        await import("expo-notifications/build/NotificationChannelManager.types");
      await setChannel(channelId, { name: "Job updates", importance: AndroidImportance.HIGH });
      channelReady = true;
    }
    const result =
      request && !current.granted
        ? await local.requestPermissionsAsync({ ios: { allowAlert: true } })
        : current;
    return result.granted ? "granted" : result.canAskAgain ? "ask" : "denied";
  } catch {
    return "unavailable";
  }
}

export async function showLocalAlert(
  row: { id: string; title: string; body: string },
  stillSignedIn: () => boolean,
) {
  if (AppState.currentState !== "active" || (await alertPermission()) !== "granted") return;
  try {
    const local = await api;
    if (!local || !stillSignedIn() || AppState.currentState !== "active") return;
    await local.schedule({
      identifier: row.id,
      content: { title: row.title, body: row.body },
      trigger: Platform.OS === "android" ? { channelId } : null,
    });
  } catch {
    // The in-app list still works on builds without local notification support.
  }
}

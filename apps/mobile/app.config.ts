/// <reference types="node" />
import { execSync } from "child_process";
import type { ExpoConfig } from "expo/config";

function git(args: string): string {
  try {
    const out = execSync(`git ${args}`, {
      cwd: __dirname,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
    return out || "unknown";
  } catch {
    return "unknown";
  }
}

function httpsHost(value: string | undefined, supabase = false): string | undefined {
  try {
    const url = new URL(value?.trim() ?? "");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      return undefined;
    if (supabase && !url.hostname.endsWith(".supabase.co")) return undefined;
    return url.hostname;
  } catch {
    return undefined;
  }
}

const profile = process.env.EAS_BUILD_PROFILE ?? "development";
const androidMapsKey = process.env.GOOGLE_MAPS_ANDROID_KEY?.trim();
const supabaseHost = httpsHost(process.env.EXPO_PUBLIC_SUPABASE_URL, true);
if (
  process.env.EAS_BUILD === "true" &&
  process.env.EAS_BUILD_PLATFORM === "android" &&
  (profile === "preview" || profile === "production")
) {
  const invalid = [
    !/^AIza.{35}$/.test(androidMapsKey ?? "") && "GOOGLE_MAPS_ANDROID_KEY",
    !supabaseHost && "EXPO_PUBLIC_SUPABASE_URL",
    !process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() && "EXPO_PUBLIC_SUPABASE_ANON_KEY",
    !httpsHost(process.env.EXPO_PUBLIC_API_URL) && "EXPO_PUBLIC_API_URL",
  ].filter(Boolean);
  if (invalid.length) throw new Error(`Invalid or missing build variables: ${invalid.join(", ")}`);
}
const config: ExpoConfig = {
  name: "Lotto Runners",
  slug: "lottorunners-mobile",
  scheme: "lottorunners",
  plugins: [
    "expo-router",
    "expo-splash-screen",
    "expo-secure-store",
    "expo-font",
    [
      "expo-location",
      {
        locationWhenInUsePermission:
          "Use your location to set your pickup or share your position during an active runner job.",
        locationAlwaysPermission: false,
        locationAlwaysAndWhenInUsePermission: false,
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: false,
      },
    ],
    [
      "expo-image-picker",
      {
        photosPermission: "Choose photos for your runner documents, vehicle or moving request.",
        cameraPermission: "Take a photo for your runner documents, vehicle or moving request.",
        microphonePermission: false,
      },
    ],
  ],
  owner: "tommykampolo",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  splash: {
    image: "./assets/splash-icon.png",
    resizeMode: "contain",
    backgroundColor: "#FFFFFF",
  },
  userInterfaceStyle: "light",
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.lottorunners.mobile",
  },
  android: {
    ...(androidMapsKey && { config: { googleMaps: { apiKey: androidMapsKey } } }),
    package: "com.lottorunners.mobile",
    softwareKeyboardLayoutMode: "resize",
    adaptiveIcon: {
      backgroundColor: "#FFFFFF",
      foregroundImage: "./assets/android-icon-foreground.png",
    },
    predictiveBackGestureEnabled: false,
  },
  extra: {
    androidMapsEnabled: Boolean(androidMapsKey),
    buildProfile: profile,
    supabaseHost: supabaseHost ?? "unknown",
    gitBranch: git("rev-parse --abbrev-ref HEAD"),
    gitSha: git("rev-parse --short HEAD"),
    eas: {
      projectId: "50a73791-5249-47fc-ba2f-37a3a5f27e60",
    },
  },
};

export default config;

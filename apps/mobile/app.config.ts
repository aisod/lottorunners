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

const config: ExpoConfig = {
  name: "Lotto Runners (dev)",
  slug: "lottorunners-mobile",
  scheme: "lottorunners",
  plugins: ["expo-router", "expo-secure-store", "expo-font"],
  owner: "tommykampolo",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  splash: {
    image: "./assets/lotto-runners-logo.png",
    resizeMode: "contain",
    backgroundColor: "#FFFFFF",
  },
  userInterfaceStyle: "light",
  ios: {
    supportsTablet: true,
  },
  android: {
    adaptiveIcon: {
      backgroundColor: "#E6F4FE",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
  },
  extra: {
    gitBranch: git("rev-parse --abbrev-ref HEAD"),
    gitSha: git("rev-parse --short HEAD"),
    eas: {
      projectId: "50a73791-5249-47fc-ba2f-37a3a5f27e60",
    },
  },
};

export default config;

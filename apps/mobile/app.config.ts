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
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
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
  },
};

export default config;

import { createRequire } from "node:module";
import { resolve } from "node:path";
import { afterEach, expect, it, vi } from "vitest";

const location = vi.hoisted(() => ({
  getForegroundPermissionsAsync: vi.fn(async () => ({ granted: false, canAskAgain: true })),
  requestForegroundPermissionsAsync: vi.fn(),
  getCurrentPositionAsync: vi.fn(),
  Accuracy: { Balanced: 3 },
}));

vi.mock("../../apps/mobile/src/supabase", () => ({ db: null }));
vi.mock("../../apps/mobile/src/ui/feedback/PermissionHost", () => ({
  explainPermission: () => Promise.resolve(true),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
  vi.clearAllMocks();
});

it("uses the device coordinates after location permission is granted", async () => {
  const mobileRequire = createRequire(resolve("apps/mobile/package.json"));
  vi.doMock(mobileRequire.resolve("react-native"), () => ({ AppState: {} }));
  vi.doMock(mobileRequire.resolve("expo-location"), () => location);
  location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  location.getCurrentPositionAsync.mockResolvedValue({
    coords: { latitude: -22.57, longitude: 17.08 },
  });
  const { currentPickup } = await import("../../apps/mobile/src/location");
  await expect(currentPickup()).resolves.toEqual({
    label: "Current location",
    point: { lat: -22.57, lng: 17.08 },
  });
});

it("explains denied location permission", async () => {
  const mobileRequire = createRequire(resolve("apps/mobile/package.json"));
  vi.doMock(mobileRequire.resolve("react-native"), () => ({ AppState: {} }));
  vi.doMock(mobileRequire.resolve("expo-location"), () => location);
  location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: false });
  const { currentPickup } = await import("../../apps/mobile/src/location");
  await expect(currentPickup()).rejects.toThrow("Location permission is off");
  expect(location.getCurrentPositionAsync).not.toHaveBeenCalled();
});

it("reports an actionable message when device location fails", async () => {
  const mobileRequire = createRequire(resolve("apps/mobile/package.json"));
  vi.doMock(mobileRequire.resolve("react-native"), () => ({ AppState: {} }));
  vi.doMock(mobileRequire.resolve("expo-location"), () => location);
  location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  location.getCurrentPositionAsync.mockRejectedValue(new Error("unsatisfied device settings"));
  const { currentPickup } = await import("../../apps/mobile/src/location");
  await expect(currentPickup()).rejects.toThrow("Could not find your location");
});

it("explains a location permission request failure without exposing system errors", async () => {
  const mobileRequire = createRequire(resolve("apps/mobile/package.json"));
  vi.doMock(mobileRequire.resolve("react-native"), () => ({ AppState: {} }));
  vi.doMock(mobileRequire.resolve("expo-location"), () => location);
  location.requestForegroundPermissionsAsync.mockRejectedValue(new Error("device error"));
  const { currentPickup } = await import("../../apps/mobile/src/location");
  await expect(currentPickup()).rejects.toThrow("Could not find your location");
});

it("stops waiting when the device never returns a location", async () => {
  vi.useFakeTimers();
  const mobileRequire = createRequire(resolve("apps/mobile/package.json"));
  vi.doMock(mobileRequire.resolve("react-native"), () => ({ AppState: {} }));
  vi.doMock(mobileRequire.resolve("expo-location"), () => location);
  location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  location.getCurrentPositionAsync.mockReturnValue(new Promise(() => {}));
  const { currentPickup } = await import("../../apps/mobile/src/location");
  const result = expect(currentPickup()).rejects.toThrow("Could not find your location");
  await vi.advanceTimersByTimeAsync(15000);
  await result;
});

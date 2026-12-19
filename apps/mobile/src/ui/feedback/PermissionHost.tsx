import { useEffect, useState } from "react";
import { Linking } from "react-native";
import { ConfirmSheet } from "./Sheets";

export type PermissionKind = "location" | "camera" | "photos";
const copy: Record<PermissionKind, { title: string; body: string }> = {
  location: { title: "Allow location", body: "Location helps find your pickup and share your position during a job." },
  camera: { title: "Allow camera", body: "Camera access lets you take photos for your booking or runner profile." },
  photos: { title: "Allow photos", body: "Photo access lets you choose an image for your booking or runner profile." },
};
type Request = { kind: PermissionKind; denied: boolean; resolve: (ok: boolean) => void };
let pending: Request | null = null;
const listeners = new Set<(value: Request | null) => void>();
function publish(value: Request | null) { pending = value; listeners.forEach((listener) => listener(value)); }
export function explainPermission(kind: PermissionKind, denied = false): Promise<boolean> {
  if (pending) return Promise.resolve(false);
  return new Promise((resolve) => publish({ kind, denied, resolve }));
}
export function PermissionHost() {
  const [request, setRequest] = useState(pending);
  useEffect(() => { listeners.add(setRequest); setRequest(pending); return () => { listeners.delete(setRequest); }; }, []);
  if (!request) return null;
  const finish = (ok: boolean) => { publish(null); request.resolve(ok); };
  return <ConfirmSheet visible title={request.denied ? copy[request.kind].title + " is off" : copy[request.kind].title}
    body={request.denied ? "Open settings to allow access, then return to Lotto Runners." : copy[request.kind].body}
    primary={{ label: request.denied ? "Open settings" : "Continue", onPress: () => { if (request.denied) void Linking.openSettings(); finish(!request.denied); } }}
    secondary={{ label: "Not now", onPress: () => finish(false) }} onClose={() => finish(false)} />;
}

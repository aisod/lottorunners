import { explainPermission } from "./ui/feedback/PermissionHost";
import { useEffect, useState } from "react";
import * as Picker from "expo-image-picker";
import { db } from "./supabase";
export const documentSlots = {
  portrait: "Profile photo",
  "id-front": "National ID front",
  "id-back": "National ID back",
  licence: "Driver’s licence",
  insurance: "Vehicle insurance",
} as const;
type Slot = keyof typeof documentSlots | "vehicle" | "cargo";
const bucketName = "mobile-private-images";
function bucket() {
  if (!db) throw Error("Sign in to use private photos.");
  return db.storage.from(bucketName);
}
export function evidencePath(uid: string, slot: Exclude<Slot, "cargo">) {
  return uid + "/runner/" + slot + ".jpg";
}
export function runnerPhotoLockMessage(status?: string | null) {
  switch (status) {
    case "pending_verification":
      return "Photos are locked while your application is under review.";
    case "approved":
      return "Photos are locked because your application is approved.";
    case "suspended":
      return "Photos are locked while your runner account is suspended.";
    default:
      return "";
  }
}

export function canPreviewPhoto(uid: string, path: string, assignedCargo: boolean) {
  const parts = path.split("/");
  if (parts.some((part) => !part || part === "." || part === ".." || /[\\%?#]/.test(part)))
    return false;
  return assignedCargo ? parts.length === 3 && parts[1] === "cargo" : parts[0] === uid;
}

export async function signedPhoto(uid: string, path: string, assignedCargo = false) {
  if (!canPreviewPhoto(uid, path, assignedCargo)) throw Error("Cannot open this photo.");
  const result = await bucket().createSignedUrl(path, 300);
  if (result.error) throw Error("Could not open private photo.");
  return result.data.signedUrl;
}
export async function pickJpeg(camera: boolean) {
  const kind = camera ? "camera" : "photos";
  const get = camera ? Picker.getCameraPermissionsAsync : Picker.getMediaLibraryPermissionsAsync;
  const request = camera ? Picker.requestCameraPermissionsAsync : Picker.requestMediaLibraryPermissionsAsync;
  const existing = await get();
  if (!existing.granted) {
    if (!existing.canAskAgain) { await explainPermission(kind, true); return; }
    if (!await explainPermission(kind)) return;
    const result = await request();
    if (!result.granted) { await explainPermission(kind, true); return; }
  }
  const options: Picker.ImagePickerOptions = {
    mediaTypes: ["images"],
    quality: 0.75,
    base64: true,
    exif: false,
  };
  const result = camera
    ? await Picker.launchCameraAsync(options)
    : await Picker.launchImageLibraryAsync(options);
  if (result.canceled) return;
  const data = result.assets[0]?.base64;
  const limit = 5 * 1024 * 1024;
  if (!data || data.length > Math.ceil(limit / 3) * 4) throw Error("Choose a photo under 5 MB.");
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const length = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
  const bytes = new ArrayBuffer((data.length / 4) * 3 - length);
  const header = new Uint8Array(bytes);
  for (let i = 0, offset = 0; i < data.length; i += 4) {
    const a = alphabet.indexOf(data[i]),
      b = alphabet.indexOf(data[i + 1]);
    const c = alphabet.indexOf(data[i + 2]),
      d = alphabet.indexOf(data[i + 3]);
    header[offset++] = (a << 2) | (b >> 4);
    if (c >= 0) header[offset++] = (b << 4) | (c >> 2);
    if (d >= 0) header[offset++] = (c << 6) | d;
  }
  if (bytes.byteLength > limit || header[0] !== 255 || header[1] !== 216 || header[2] !== 255)
    throw Error("Choose a JPEG photo under 5 MB.");
  return bytes;
}

export async function pickPrivatePhoto(uid: string, slot: Slot, camera: boolean) {
  const bytes = await pickJpeg(camera);
  if (!bytes) return;
  const path =
    slot === "cargo"
      ? uid +
        "/cargo/" +
        Date.now().toString(36) +
        "-" +
        Math.random().toString(36).slice(2) +
        ".jpg"
      : evidencePath(uid, slot);
  const { error } = await bucket().upload(path, bytes, {
    contentType: "image/jpeg",
    cacheControl: "0",
    upsert: slot !== "cargo",
  });
  if (error) throw Error("Could not save private photo. Check your connection and try again.");
  return path;
}
export function useRunnerEvidence(uid?: string) {
  const [paths, setPaths] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0),
    [loading, setLoading] = useState(Boolean(uid));
  const [error, setError] = useState("");
  useEffect(() => {
    if (!uid) return;
    let active = true;
    setLoading(true);
    setError("");
    async function load(owner: string) {
      try {
        const { data, error } = await bucket().list(owner + "/runner");
        if (error) throw error;
        if (active) setPaths(data.map((file) => owner + "/runner/" + file.name));
      } catch {
        if (active) setError("Could not load private runner photos.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load(uid);
    return () => {
      active = false;
    };
  }, [uid, attempt]);
  return {
    paths,
    loading,
    error,
    retry: () => setAttempt((n) => n + 1),
    record: (path: string) => setPaths((list) => (list.includes(path) ? list : [...list, path])),
  };
}

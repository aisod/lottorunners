import * as SecureStore from "expo-secure-store";
import { ROLES, type Role } from "./data";

const KEY = "mobile-last-profile";
export type CachedProfile = { profileId: string; roles: Role[]; activeRole: Role; displayName: string | null };

export async function readProfileCache(userId: string): Promise<CachedProfile | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as CachedProfile;
    if (value.profileId !== userId || !Array.isArray(value.roles) || !value.roles.length ||
      !value.roles.every((role) => ROLES.includes(role)) || !value.roles.includes(value.activeRole) ||
      !(value.displayName === null || typeof value.displayName === "string")) return null;
    return { profileId: value.profileId, roles: value.roles, activeRole: value.activeRole, displayName: value.displayName };
  } catch { return null; }
}

export async function writeProfileCache(value: CachedProfile): Promise<void> {
  const { profileId, roles, activeRole, displayName } = value;
  await SecureStore.setItemAsync(KEY, JSON.stringify({ profileId, roles, activeRole, displayName }), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

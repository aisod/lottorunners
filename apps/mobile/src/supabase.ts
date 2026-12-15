import * as SecureStore from "expo-secure-store";
import { createClient } from "@supabase/supabase-js";
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export function localEndpoint(value: string) {
  try {
    const address = new URL(value),
      h = address.hostname;
    return (
      ["http:", "https:"].includes(address.protocol) &&
      (["localhost", "[::1]"].includes(h) ||
        (/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d/.test(h) &&
          /^\d+\.\d+\.\d+\.\d+$/.test(h)))
    );
  } catch {
    return false;
  }
}
function releaseEndpoint(value: string) {
  try {
    const address = new URL(value);
    return (
      address.protocol === "https:" && !!address.hostname && !address.username && !address.password
    );
  } catch {
    return false;
  }
}
const productApi = process.env.EXPO_PUBLIC_API_URL?.trim();
export const productApiOrigin = productApi && (__DEV__ ? localEndpoint(productApi) : releaseEndpoint(productApi))
  ? new URL(productApi).origin
  : null;
// The only online database a development build may use. Never add the live project here.
const testProject = "https://vafmmfjwohhazwnqrtio.supabase.co";
export const blocked = __DEV__
  ? Boolean(url && (!anonKey || (url !== testProject && !localEndpoint(url))))
  : !url || !anonKey || !releaseEndpoint(url);
export const storageKey =
  url && anonKey && !blocked
    ? "lr-supabase-" + new URL(url).host.replace(/[^a-zA-Z0-9.-]/g, "_")
    : "";
export const db =
  url && anonKey && !blocked
    ? createClient(url, anonKey, {
        auth: {
          storageKey,
          flowType: "pkce",
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          storage: {
            getItem: SecureStore.getItemAsync,
            setItem: (k, v) =>
              SecureStore.setItemAsync(k, v, {
                keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
              }),
            removeItem: SecureStore.deleteItemAsync,
          },
        },
      })
    : null;

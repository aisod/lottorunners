import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { createURL } from "expo-linking";
import { AppState } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { Session } from "@supabase/supabase-js";
import { ROLES, type Role } from "./data";
import { db, blocked, storageKey } from "./supabase";
import { isAccountGone } from "./session-ended";
import { signupProfile } from "./signup-profile";
import { readProfileCache, writeProfileCache } from "./profile-cache";
type AccountProfile = {
  id: string;
  email: string;
  display_name: string | null;
  phone: string | null;
  roles: Role[];
  primary_role: Role;
  runner_status: string | null;
  documents?: Record<string, string>;
  ride_categories: string[] | null;
};
export type Profile = AccountProfile & { activeRole: Role };
function authClient() {
  if (!db) throw new Error("Configure a database connection to use account services.");
  return db.auth;
}
export function useAccount() {
  const [session, setSession] = useState<Session | null>(null),
    [ready, setReady] = useState(!db),
    [profile, setProfile] = useState<AccountProfile | null>(null);
  const [selection, setSelection] = useState<{ userId: string; role: Role } | null>(null);
  const [error, setError] = useState<{
    kind: "storage" | "profile" | "config";
    message: string;
  } | null>(
    blocked
      ? {
          kind: "config",
          message: __DEV__
            ? "Configure a local Supabase URL."
            : "This build needs an HTTPS database address and its public client key.",
        }
      : null,
  );
  const [attempt, setAttempt] = useState(0);
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [mockSignedIn, setMockSignedIn] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [sessionEnded, setSessionEnded] = useState<{ email: string; userId: string } | null>(null);
  const previousSession = useRef<Session | null>(null);
  const intentionalSignOut = useRef(false);
  const storageFailed = error?.kind === "storage";
  const pendingRecoveryOwner = useRef("");
  const uid = session?.user.id;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  useEffect(() => {
    if (!db) return;
    const client = db;
    let active = true;
    const recoveryKey = storageKey + "-recovery-user";
    const auth = client.auth.onAuthStateChange(async (event, next) => {
      if (!active) return;
      if (event === "SIGNED_OUT" && previousSession.current && !intentionalSignOut.current) {
        setSessionEnded({ email: previousSession.current.user.email ?? "", userId: previousSession.current.user.id });
      }
      previousSession.current = next;
      if (!next || event === "SIGNED_OUT") setSelection(null);
      try {
        if (event === "PASSWORD_RECOVERY" && next) pendingRecoveryOwner.current = next.user.id;
        if (next && pendingRecoveryOwner.current === next.user.id) {
          await SecureStore.setItemAsync(recoveryKey, next.user.id, {
            keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
          });
          pendingRecoveryOwner.current = "";
        } else if (event === "SIGNED_OUT") {
          pendingRecoveryOwner.current = "";
          await SecureStore.deleteItemAsync(recoveryKey);
        }
        const owner = next ? await SecureStore.getItemAsync(recoveryKey) : null;
        if (!active) return;
        setRecovering(!!next && owner === next.user.id);
        setError((previous) => (previous?.kind === "storage" ? null : previous));
      } catch {
        if (!active) return;
        setError({ kind: "storage", message: "Could not access secure account storage." });
      }
      setSession(next);
      setReady(true);
    });
    const sync = (state: string) => {
      if (state === "active") client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    };
    sync(AppState.currentState);
    const listener = AppState.addEventListener("change", sync);
    return () => {
      active = false;
      auth.data.subscription.unsubscribe();
      listener.remove();
      client.auth.stopAutoRefresh();
    };
  }, [attempt]);
  useEffect(() => {
    if (!db || !uid || recovering || storageFailed) {
      setProfile(null);
      setError((previous) => (previous?.kind === "profile" ? null : previous));
      return;
    }
    let active = true;
    const client = db;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    setError((previous) => (previous?.kind === "profile" ? null : previous));
    async function load() {
      const cached = await readProfileCache(uid!);
      if (!active) return;
      if (cached && profileRef.current?.id !== uid) {
        const restored: AccountProfile = {
          id: uid!, email: session?.user.email ?? "", display_name: cached.displayName,
          phone: null, roles: cached.roles, primary_role: cached.activeRole,
          runner_status: null, ride_categories: null,
        };
        profileRef.current = restored;
        setProfile(restored);
        setSelection({ userId: uid!, role: cached.activeRole });
      }
      const { data, error } = await client
        .from("profiles")
        .select(
          "email,display_name,phone,roles,primary_role,runner_status,ride_categories,documents",
        )
        .eq("id", uid)
        .abortSignal(controller.signal)
        .single();
      if (!active) return;
      const roles = ROLES.filter((role) => Array.isArray(data?.roles) && data.roles.includes(role));
      // Older profiles can have assigned roles without a primary role.
      const fallbackOrder: Role[] = ["business", "runner", "customer", "admin"];
      if (data?.runner_status && data.runner_status !== "not_started")
        fallbackOrder.unshift("runner");
      const primary =
        roles.find((role) => role === data?.primary_role) ??
        fallbackOrder.find((role) => roles.includes(role));
      if (error || !primary || !data || typeof data.email !== "string" || !data.email.trim()) {
        if (profileRef.current?.id !== uid)
          setError({ kind: "profile", message: "Unable to load your account role." });
        return;
      }
      const updated = { ...data, id: uid, roles, primary_role: primary } as AccountProfile;
      profileRef.current = updated;
      setProfile(updated);
      const selected = selection && selection.userId === uid && roles.includes(selection.role) ? selection.role :
        cached && roles.includes(cached.activeRole) ? cached.activeRole : primary;
      if (cached && roles.includes(selected)) setSelection({ userId: uid!, role: selected });
      void writeProfileCache({ profileId: uid!, roles, activeRole: selected, displayName: data.display_name }).catch(() => {});
    }
    void load().catch(() => {
      if (active && profileRef.current?.id !== uid)
        setError({ kind: "profile", message: "Unable to load your account." });
    });
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [uid, attempt, profileAttempt, recovering, storageFailed]);
  // An account removed on the server keeps a valid token until it expires. Ask the auth server
  // periodically and sign this device out as soon as it says the account is gone.
  useEffect(() => {
    if (!db || !uid) return;
    const client = db;
    let active = true;
    async function check() {
      const { error } = await client.auth.getUser();
      if (active && isAccountGone(error)) {
        intentionalSignOut.current = true;
        try { await client.auth.signOut({ scope: "local" }); }
        finally { intentionalSignOut.current = false; }
      }
    }
    const timer = setInterval(() => void check().catch(() => undefined), 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [uid]);
  const [challenge, setChallenge] = useState<{
    type: "sms" | "phone_change";
    phone: string;
  } | null>(null);
  const exchange = useRef<{ code: string; flowId?: string; request: Promise<void> } | null>(null);
  const beginPhone = useCallback(async (phone: string) => {
    const { error } = await authClient().signInWithOtp({
      phone,
      options: { shouldCreateUser: false },
    });
    if (error) throw error;
    setChallenge({ type: "sms", phone });
  }, []);
  const exchangeCode = useCallback(async (code: string, flowId?: string) => {
    if (exchange.current?.code === code && exchange.current.flowId === flowId)
      return exchange.current.request;
    const request = authClient()
      .exchangeCodeForSession(code, flowId ? { flowId } : undefined)
      .then(({ error }) => {
        if (error) throw error;
      });
    exchange.current = { code, flowId, request };
    try {
      await request;
    } catch (error) {
      if (exchange.current?.request === request) exchange.current = null;
      throw error;
    }
  }, []);
  const current = uid && uid === profile?.id && !recovering && !storageFailed ? profile : null;
  const activeRole =
    current?.roles.length === 1
      ? current.roles[0]
      : current && selection?.userId === current.id && current.roles.includes(selection.role)
        ? selection.role
        : null;
  const workspaceProfile = useMemo(
    () => (current && activeRole ? { ...current, activeRole } : null),
    [current, activeRole],
  );
  return useMemo(
    () => ({
      session,
      sessionEnded,
      clearSessionEnded: () => setSessionEnded(null),
      profile: workspaceProfile,
      updateRunnerProfile: (
        id: string,
        fields: Partial<Pick<AccountProfile, "documents" | "runner_status" | "ride_categories">>,
      ) => {
        setProfile((old) => (old?.id === id ? { ...old, ...fields } : old));
      },
      roleChoices:
        current && !activeRole
          ? [current.primary_role, ...current.roles.filter((role) => role !== current.primary_role)]
          : [],
      chooseRole: (role: Role) => {
        if (current?.roles.includes(role)) {
          setSelection({ userId: current.id, role });
          void writeProfileCache({ profileId: current.id, roles: current.roles, activeRole: role, displayName: current.display_name }).catch(() => {});
        }
      },
      ready: ready && (!uid || !!current || recovering || !!error),
      failure: error?.message ?? "",
      retry: () => setAttempt((n) => n + 1),
      refreshProfile: () => setProfileAttempt((n) => n + 1),
      beginPhone,
      phoneType: challenge?.type,
      linkPhone: async (phone: string) => {
        const { error } = await authClient().updateUser({ phone });
        if (error) throw error;
        setChallenge({ type: "phone_change", phone });
      },
      phoneChallenge: challenge?.phone,
      exchangeCode,
      signIn: async (email: string, password: string) => {
        const { error } = await authClient().signInWithPassword({ email, password });
        if (error) throw error;
      },
      register: async (
        email: string,
        password: string,
        phone: string,
        role: Exclude<Role, "admin">,
        name: string,
      ) => {
        const { data, error } = await authClient().signUp({
          email,
          password,
          options: {
            emailRedirectTo: createURL("/customer/signin"),
            data: signupProfile(name, phone, role),
          },
        });
        if (error) throw error;
        return !!data.session;
      },
      verifyPhone: async (code: string) => {
        if (!challenge) throw new Error("Request a new code.");
        const { error } = await authClient().verifyOtp({
          phone: challenge.phone,
          token: code,
          type: challenge.type,
        });
        if (error) throw error;
        setChallenge(null);
      },
      requestReset: async (email: string) => {
        const { error } = await authClient().resetPasswordForEmail(email, {
          redirectTo: createURL("/customer/reset-password"),
        });
        if (error) throw error;
      },
      resetPassword: async (password: string) => {
        if (!recovering) throw new Error("Open the reset link on this device.");
        const auth = authClient();
        const { error } = await auth.updateUser({ password });
        if (error) throw error;
        intentionalSignOut.current = true;
        const result = await auth.signOut({ scope: "local" }).finally(() => { intentionalSignOut.current = false; });
        if (result.error) throw result.error;
        exchange.current = null;
      },
      signedIn: db ? !!current : __DEV__ && mockSignedIn && !blocked,
      configured: !!db,
      mockSignedIn,
      setMockSignedIn,
      recovering,
      signOut: async () => {
        setChallenge(null);
        if (db) {
          intentionalSignOut.current = true;
          setSessionEnded(null);
          const { error } = await db.auth.signOut({ scope: "local" }).finally(() => { intentionalSignOut.current = false; });
          if (error) throw error;
          exchange.current = null;
        } else setMockSignedIn(false);
      },
    }),
    [
      session,
      sessionEnded,
      current,
      workspaceProfile,
      beginPhone,
      exchangeCode,
      activeRole,
      ready,
      uid,
      recovering,
      error,
      challenge,
      mockSignedIn,
    ],
  );
}
export type Account = ReturnType<typeof useAccount>;

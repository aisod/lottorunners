import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import type { Profile } from "./account";
import { db } from "./supabase";
import { showLocalAlert } from "./local-alerts";
import type { Stop } from "./data";
import * as mock from "./mock";
import { formatLocalDate } from "./format-date";

export type SavedPlace = Stop & { id: string; nickname: string };
type Plan = {
  id: string;
  title: string;
  price: number;
  perks: string;
  period: string;
  termDays?: number;
  coveredService?: string;
  bookings?: number;
  maxMembers?: number;
};
type Notice = {
  id: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
};
type Transaction = {
  id: string;
  label: string;
  date: string;
  amount: number;
  jobId?: string;
  paymentType?: "full" | "first_half" | "second_half";
  ref?: string;
  status?: "pending" | "processing" | "completed" | "failed" | "refunded" | "expired";
};
type Company = { company: string; billingEmail: string; costCenter: string; policy: string };
const blankCompany: Company = { company: "", billingEmail: "", costCenter: "", policy: "" };
const placeColumns = "id,label,address,lat,lng";
function place(row: {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
}): SavedPlace {
  return {
    id: row.id,
    nickname: row.label,
    label: row.address,
    point: { lat: row.lat, lng: row.lng },
  };
}
type Client = NonNullable<typeof db>;
async function savedPlaces(client: Client, profile: Profile) {
  const { data, error } = await client
    .from("saved_places")
    .select(placeColumns)
    .eq("user_id", profile.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(place);
}
async function packages(client: Client) {
  const { data, error } = await client
    .from("subscription_packages")
    .select("*")
    .eq("active", true)
    .order("sort_order");
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    title: r.name,
    price: Number(r.price_nad),
    perks: r.perks,
    period: r.period,
    termDays: r.term_days ?? undefined,
    coveredService: r.covered_service ?? undefined,
    bookings: r.covered_bookings ?? undefined,
    maxMembers: r.max_members ?? undefined,
  })) as Plan[];
}
async function notifications(client: Client, profile: Profile) {
  const { data, error } = await client
    .from("notifications")
    .select("id,title,body,read_at,created_at")
    .eq("user_id", profile.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data as Notice[];
}
function useNotices(profile: Profile | null) {
  const notices = useResource(profile, notifications, (): Notice[] =>
    db ? [] : mock.CUSTOMER_NOTICES,
  );
  const [live, setLive] = useState(false);
  const { retry, update } = notices;
  const userId = profile?.id;
  // Subscribe only after a successful first read. Deployments without the table
  // get one quiet read failure, not a loop of failed channel joins.
  const available = !!userId && notices.loaded && !notices.error;
  useEffect(() => {
    if (!db || !available || !userId) return;
    const client = db;
    let active = true;
    const seen = new Set<string>();
    const resume = AppState.addEventListener("change", (state) => {
      if (state === "active") void retry();
    });
    const channel = client
      .channel("mobile-notifications-" + userId)
      .on<Notice & { user_id: string }>(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: "user_id=eq." + userId },
        (event) => {
          if (!active || event.eventType === "DELETE" || event.new.user_id !== userId) return;
          const row = event.new;
          if (event.eventType === "INSERT" && !row.read_at && !seen.has(row.id)) {
            void showLocalAlert(row, () => active);
          }
          seen.add(row.id);
          update((previous) => {
            if (previous.find((notice) => notice.id === row.id)?.read_at) return previous;
            return [row, ...previous.filter((notice) => notice.id !== row.id)].sort(
              (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
            );
          });
        },
      )
      .on("system", {}, (message) => {
        if (active && message?.extension === "postgres_changes") setLive(message.status === "ok");
      })
      .subscribe((status) => {
        if (!active) return;
        setLive(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") void retry();
      });
    return () => {
      active = false;
      resume.remove();
      void client.removeChannel(channel).catch(() => {});
    };
  }, [available, userId, retry, update]);
  return useMemo(() => ({ ...notices, live: available && live }), [notices, available, live]);
}
async function finance(client: Client, profile: Profile) {
  const email = profile.email.trim().toLowerCase();
  const runner = profile.activeRole === "runner";
  const request = runner
    ? client
        .from("withdrawal_requests")
        .select("id,amount_nad,status,created_at")
        .eq("runner_email", email)
    : client
        .from("payments")
        .select("id,amount_nad,status,created_at,job_id,payment_type,ref")
        .eq("customer_email", email);
  const { data, error } = await request.order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    label: (runner ? "Payout" : "Payment") + " · " + r.status,
    date: formatLocalDate(new Date(r.created_at)),
    amount: (runner || r.status === "refunded" ? 1 : -1) * Number(r.amount_nad),
    ...("job_id" in r
      ? { jobId: r.job_id, paymentType: r.payment_type, ref: r.ref, status: r.status }
      : {}),
  })) as Transaction[];
}
async function companyProfile(client: Client, profile: Profile): Promise<Company> {
  const { data, error } = await client
    .from("business_profiles")
    .select("company,billing_email,cost_center,policy")
    .eq("user_id", profile.id)
    .maybeSingle();
  if (error) throw error;
  return {
    company: data?.company ?? profile.display_name ?? "",
    billingEmail: data?.billing_email ?? profile.email,
    costCenter: data?.cost_center ?? "",
    policy: data?.policy ?? "",
  };
}
// Each query owns its error, retry and revision. A late read cannot overwrite an acknowledged write.
export function useResource<T>(
  profile: Profile | null,
  load: (client: Client, profile: Profile) => Promise<T>,
  initial: () => T,
) {
  const [data, setData] = useState(initial),
    [loaded, setLoaded] = useState(false),
    [loading, setLoading] = useState(!!db),
    [error, setError] = useState("");
  const version = useRef(0);
  const retry = useCallback(async () => {
    const ticket = ++version.current;
    if (!db || !profile) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const next = await load(db, profile);
      if (ticket === version.current) {
        setData(next);
        setLoaded(true);
      }
    } catch {
      if (ticket === version.current) setError("Could not load this information.");
    } finally {
      if (ticket === version.current) setLoading(false);
    }
  }, [profile, load]);
  useEffect(() => {
    void retry();
    return () => {
      version.current++;
    };
  }, [retry]);
  // Writes are applied after the database confirms them.
  const update = useCallback((change: (old: T) => T) => {
    version.current++;
    setData(change);
    setError("");
    setLoading(false);
  }, []);
  return useMemo(
    () => ({ data, loaded, loading, error, retry, update }),
    [data, loaded, loading, error, retry, update],
  );
}
export function useWorkspaceData(profile: Profile | null) {
  const saved = useResource(profile, savedPlaces, (): SavedPlace[] =>
    db
      ? []
      : mock.PLACES.map((p, i) => ({ ...p, id: String(i), nickname: i === 0 ? "Home" : p.label })),
  );
  const plans = useResource(profile, packages, (): Plan[] =>
    db ? [] : mock.PACKAGES.map((p) => ({ ...p, id: p.title, period: "month" })),
  );
  const notices = useNotices(profile);
  const wallet = useResource(
    profile && ["customer", "runner"].includes(profile.activeRole) ? profile : null,
    finance,
    (): Transaction[] => (db ? [] : mock.TRANSACTIONS.map((r, i) => ({ ...r, id: String(i) }))),
  );
  const organization = useResource(
    profile?.activeRole === "business" ? profile : null,
    companyProfile,
    () => (db ? blankCompany : mock.BUSINESS_PROFILE),
  );
  return useMemo(() => {
    async function savePlace(input: Omit<SavedPlace, "id">, id?: string) {
      const nickname = input.nickname.trim(),
        address = input.label.trim(),
        { lat, lng } = input.point;
      if (
        !nickname ||
        nickname.length > 60 ||
        !address ||
        address.length > 200 ||
        !Number.isFinite(lat) ||
        Math.abs(lat) > 90 ||
        !Number.isFinite(lng) ||
        Math.abs(lng) > 180
      )
        throw Error("Enter a label, address and valid coordinates.");
      let next = { ...input, label: address, nickname, id: id ?? String(Date.now()) };
      if (db) {
        if (!profile) throw Error("Sign in to save places.");
        const fields = { label: nickname, address, lat, lng };
        const query = id
          ? db.from("saved_places").update(fields).eq("id", id).eq("user_id", profile.id)
          : db.from("saved_places").insert({ ...fields, user_id: profile.id });
        const { data, error } = await query.select(placeColumns).single();
        if (error) throw Error("Could not save the address.");
        next = place(data);
      }
      saved.update((rows) => [next, ...rows.filter((p) => p.id !== next.id)]);
    }
    async function deletePlace(id: string) {
      if (db) {
        if (!profile) throw Error("Sign in to edit places.");
        const { error } = await db
          .from("saved_places")
          .delete()
          .eq("id", id)
          .eq("user_id", profile.id)
          .select("id")
          .single();
        if (error) throw Error("Could not remove the address.");
      }
      saved.update((rows) => rows.filter((p) => p.id !== id));
    }
    async function markRead(id: string) {
      const stamp = new Date().toISOString();
      if (db) {
        if (!profile) throw Error("Sign in to read notifications.");
        const { error } = await db
          .from("notifications")
          .update({ read_at: stamp })
          .eq("id", id)
          .eq("user_id", profile.id)
          .select("id")
          .single();
        if (error) throw Error("Could not mark the notification as read.");
      }
      notices.update((rows) => rows.map((n) => (n.id === id ? { ...n, read_at: stamp } : n)));
    }
    async function saveWorkspace(fields: Company) {
      if (db) {
        if (profile?.activeRole !== "business") throw Error("Sign in as a business.");
        const { error } = await db
          .from("business_profiles")
          .upsert(
            {
              user_id: profile.id,
              company: fields.company,
              billing_email: fields.billingEmail,
              cost_center: fields.costCenter,
              policy: fields.policy,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" },
          )
          .select("user_id")
          .single();
        if (error) throw Error("Could not save the business profile.");
      }
      organization.update(() => fields);
    }
    return {
      saved,
      plans,
      notices,
      wallet,
      organization,
      company: organization.data,
      saveWorkspace,
      savePlace,
      deletePlace,
      markRead,
    };
  }, [profile, saved, plans, notices, wallet, organization]);
}

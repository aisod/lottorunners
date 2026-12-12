import {
  createContext,
  useContext,
  useEffect,
  useCallback,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  HOME_LOCATION,
  PLACES,
  PACKAGES,
  NEW_BATCH,
  BUSINESS_RATES,
  BUSINESS_PROFILE,
  type BatchDraft,
  PERFORMANCE,
  HISTORY,
  TRANSACTIONS,
  RIDES,
  ROLES,
  ERRANDS,
  type Stops,
  type Ride,
  type Errand,
  NEARBY_RUNNERS,
  NEXT_STATUS,
  STATUS_LABEL,
  SAMPLE_JOBS,
  SERVICES,
  USERS,
  type Job,
  type JobDraft,
  type Role,
  type ServiceType,
  type User,
} from "./data";

import { TRUCKS, EMPTY_DETAILS, type BookingDetails } from "./data";
import { Alert, AppState } from "react-native";
import { usePathname, useGlobalSearchParams } from "expo-router";
import { createURL } from "expo-linking";
import * as SecureStore from "expo-secure-store";
import { createClient, type Session } from "@supabase/supabase-js";
import type { MapPoint } from "./data";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
export const devAutoLogin = __DEV__ && process.env.EXPO_PUBLIC_DEV_AUTOLOGIN === "1";
function localEndpoint(value: string) {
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
const blocked = Boolean(url && anonKey && !localEndpoint(url));
const storageKey =
  url && anonKey && !blocked
    ? "lr-supabase-" + new URL(url).host.replace(/[^a-zA-Z0-9.-]/g, "_")
    : "";
const db =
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

type Profile = {
  email: string;
  display_name: string | null;
  phone: string | null;
  roles: Role[];
  primary_role: Role;
  runner_status: string | null;
  ride_categories: string[] | null;
  documents: Record<string, string> | null;
};
type Payload = {
  id: string;
  status: Job["status"] | "declined";
  customerId: string;
  customerEmail: string;
  customerPhone?: string;
  runnerId?: string;
  runnerEmail?: string;
  runnerPhone?: string;
  runnerName?: string;
  source?: "customer" | "business";
  businessId?: string;
  businessEmail?: string;
  batchName?: string;
  batchStops?: { address: string; coord: MapPoint; notes?: string; completedAt?: number }[];
  currentStopIndex?: number;
  serviceType: ServiceType;
  subType?: string;
  estimatedFare: number;
  pickupAddress: string;
  pickup: MapPoint;
  dropoffAddress: string;
  dropoff: MapPoint;
  description?: string;
  distanceKm: number;
  etaMin: number;
  createdAt: number;
  scheduledAt?: number;
  completedAt?: number;
  rating?: number;
};
type JobRow = { id: string; payload: Payload; updated_at: string };
function fromPayload({ id, payload: p }: JobRow): Job[] {
  if (!p || !(p.serviceType in SERVICES) || !(p.status in STATUS_LABEL) || p.status === "declined")
    return [];
  return [
    {
      id,
      status: p.status,
      service: p.serviceType,
      customer: (p.businessEmail || p.businessId || p.customerEmail || p.customerId)
        ?.trim()
        .toLowerCase(),
      runner: (p.runnerEmail || p.runnerId)?.trim().toLowerCase(),
      runnerPhone: p.runnerPhone,
      runnerName: p.runnerName,
      customerPhone: p.customerPhone,
      from: p.pickupAddress,
      to: p.dropoffAddress,
      stops: {
        pickup: { label: p.pickupAddress, point: p.pickup },
        destination: { label: p.dropoffAddress, point: p.dropoff },
      },
      fareNad: Number.isFinite(p.estimatedFare) ? p.estimatedFare : 0,
      createdAt: p.createdAt,
      completedAt: p.completedAt,
      scheduledAt: p.scheduledAt,
      rating: p.rating,
      etaMin: p.etaMin,
      distanceKm: p.distanceKm,
      batch: p.source === "business" ? p.batchName || "Business batch" : undefined,
      dropoffs: p.batchStops?.map((s) => s.address),
      stopIndex: p.currentStopIndex,
      stopNotes: p.batchStops?.map((s) => s.notes ?? ""),
      routeStops: p.batchStops?.map((s) => ({ label: s.address, point: s.coord })),
      variant:
        [...RIDES, ...TRUCKS, ...ERRANDS].find((r) => r.id === p.subType)?.label ?? p.subType,
      details: {
        ...EMPTY_DETAILS,
        task: p.description ?? "",
        instructions: p.description ?? "",
        movingNotes: p.description ?? "",
      },
    },
  ];
}
function newPayload(job: Job, user: User, role: Role) {
  const variants =
    job.service === "ride"
      ? RIDES
      : job.service === "errand"
        ? ERRANDS
        : job.service === "truck"
          ? TRUCKS
          : [];
  const subtype = variants.find((v) => v.label === job.variant)?.id ?? job.variant;
  return {
    id: job.id,
    status: "pending",
    customerId: user.email,
    customerEmail: user.email,
    customerName: user.name,
    customerPhone: user.phone,
    serviceType: job.service,
    subType: subtype,
    errandCategory: job.service === "errand" ? subtype : undefined,
    description:
      job.service === "errand"
        ? [job.details?.task, job.details?.storePreference].filter(Boolean).join(" · ")
        : job.service === "truck"
          ? job.details?.movingNotes
          : job.service === "delivery"
            ? job.details?.instructions
            : undefined,
    estimatedFare: job.fareNad,
    pickupAddress: job.from,
    pickup: job.stops?.pickup?.point,
    dropoffAddress: job.to,
    dropoff: job.stops?.destination?.point,
    paymentMethod: role === "business" ? "cash" : "momo",
    scheduleMode: job.scheduledAt ? "later" : "now",
    scheduledAt: job.scheduledAt,
    distanceKm: job.distanceKm ?? 0,
    etaMin: job.etaMin ?? 0,
    createdAt: job.createdAt,
    basketValue:
      subtype === "personal_shopper" ? Number(job.details?.budget) || undefined : undefined,
    durationMin:
      subtype === "queue_sitting" ? Number(job.details?.duration) || undefined : undefined,
    source: role,
    businessId: job.batch ? user.email : undefined,
    businessEmail: job.batch ? user.email : undefined,
    businessName: job.batch ? user.name : undefined,
    batchName: job.batch,
    batchId: job.batch ? job.id : undefined,
    currentStopIndex: job.batch ? 0 : undefined,
    batchStops: job.routeStops?.map((s, i) => ({
      address: s.label,
      coord: s.point,
      notes: job.stopNotes?.[i],
    })),
  };
}

function useAccount() {
  const path = usePathname();
  const { code } = useGlobalSearchParams();
  const [session, setSession] = useState<Session | null>(null),
    [ready, setReady] = useState(!db),
    [profile, setProfile] = useState<Profile | null>(null);
  const [failure, setFailure] = useState(blocked ? "Configure a local Supabase URL." : ""),
    [retry, setRetry] = useState(0);
  const [profileId, setProfileId] = useState(""),
    [mockSignedIn, setMockSignedIn] = useState(!db && !blocked);
  const [recovering, setRecovering] = useState(false);
  const [storageFailure, setStorageFailure] = useState("");
  const [storageRetry, setStorageRetry] = useState(0);
  const attempted = useRef(false);
  const pendingRecoveryOwner = useRef("");
  const uid = session?.user.id;
  useEffect(() => {
    if (!db) return;
    const client = db;
    let active = true;
    const recoveryKey = storageKey + "-recovery-user";
    const auth = client.auth.onAuthStateChange(async (event, next) => {
      if (!active) return;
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
        setStorageFailure("");
      } catch {
        if (!active) return;
        setStorageFailure("Could not access secure account storage.");
      }
      if (next) attempted.current = true;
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
  }, [storageRetry]);
  useEffect(() => {
    setProfile(null);
    setProfileId("");
    if (!db || !uid || recovering || storageFailure) {
      if (!blocked) setFailure("");
      return;
    }
    let active = true;
    const client = db;
    setFailure("");
    async function load() {
      const { data, error } = await client
        .from("profiles")
        .select(
          "email,display_name,phone,roles,primary_role,runner_status,ride_categories,documents",
        )
        .eq("id", uid)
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
        setFailure("Unable to load your account role.");
        return;
      }
      setProfile({ ...data, roles, primary_role: primary } as Profile);
      setProfileId(uid!);
    }
    void load().catch(() => {
      if (active) setFailure("Unable to load your account.");
    });
    return () => {
      active = false;
    };
  }, [uid, retry, recovering, storageFailure]);
  const signSeed = async (role: Role) => {
    if (!devAutoLogin || !db) return;
    const password = process.env.EXPO_PUBLIC_DEV_SEED_PASSWORD;
    if (!password) {
      Alert.alert("Development sign-in", "Configure the seed password.");
      return;
    }
    const { error } = await db.auth.signInWithPassword({ email: USERS[role].email, password });
    if (error) Alert.alert("Development sign-in", error.message);
  };
  useEffect(() => {
    if (
      db &&
      ready &&
      !uid &&
      !code &&
      path !== "/customer/reset-password" &&
      !storageFailure &&
      devAutoLogin &&
      !attempted.current
    ) {
      attempted.current = true;
      void signSeed("customer");
    }
  }, [ready, uid, code, path, storageFailure]);
  const [phoneType, setPhoneType] = useState<"sms" | "phone_change">("sms");
  const [phoneChallenge, setPhoneChallenge] = useState("");
  const exchange = useRef<{ code: string; flowId?: string; request: Promise<void> } | null>(null);
  function authClient() {
    if (!db) throw new Error("Configure local Supabase to use account services.");
    return db.auth;
  }
  async function beginPhone(phone: string) {
    const { error } = await authClient().signInWithOtp({
      phone,
      options: { shouldCreateUser: false },
    });
    if (error) throw error;
    setPhoneType("sms");
    setPhoneChallenge(phone);
  }
  async function exchangeCode(code: string, flowId?: string) {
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
  }
  const current = uid && uid === profileId && !recovering && !storageFailure ? profile : null;
  return {
    session,
    profile: current,
    ready: ready && (!uid || !!current || recovering || !!failure || !!storageFailure),
    failure: storageFailure || (recovering ? "" : failure),
    retry: () => (storageFailure ? setStorageRetry((n) => n + 1) : setRetry((n) => n + 1)),
    signSeed,
    beginPhone,
    phoneType,
    linkPhone: async (phone: string) => {
      const { error } = await authClient().updateUser({ phone });
      if (error) throw error;
      setPhoneType("phone_change");
      setPhoneChallenge(phone);
    },
    phoneChallenge,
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
    ) => {
      const { data, error } = await authClient().signUp({
        email,
        password,
        options: {
          emailRedirectTo: createURL("/customer/signin"),
          data: {
            phone,
            roles: role === "customer" ? role : "customer," + role,
            primary_role: role,
          },
        },
      });
      if (error) throw error;
      return !!data.session;
    },
    verifyPhone: async (code: string) => {
      if (!phoneChallenge) throw new Error("Request a new code.");
      const { error } = await authClient().verifyOtp({
        phone: phoneChallenge,
        token: code,
        type: phoneType,
      });
      if (error) throw error;
      setPhoneChallenge("");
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
      const result = await auth.signOut({ scope: "local" });
      if (result.error) throw result.error;
      exchange.current = null;
    },
    signedIn: db ? !!current : mockSignedIn && !blocked,
    configured: !!db,
    mockSignedIn,
    setMockSignedIn,
    recovering,
    signOut: async () => {
      attempted.current = true;
      setPhoneChallenge("");
      if (db) {
        const { error } = await db.auth.signOut({ scope: "local" });
        if (error) throw error;
        exchange.current = null;
      } else setMockSignedIn(false);
    },
  };
}
type Account = ReturnType<typeof useAccount>;

function useBookingDetails() {
  const [truckPrices, setTruckPrices] = useState<Record<string, number>>({});
  const trucks = TRUCKS.map((t) => ({ ...t, base: truckPrices[t.id] ?? t.base }));
  const [details, setDetails] = useState(EMPTY_DETAILS);
  const [truckId, setTruckId] = useState<string>(TRUCKS[0].id);
  const truck = trucks.find((t) => t.id === truckId) ?? trucks[0];
  const setTruck = (selected: typeof truck) => setTruckId(selected.id);
  const updateDetails = (patch: Partial<BookingDetails>) =>
    setDetails((previous) => ({ ...previous, ...patch }));
  return { details, updateDetails, truck, setTruck, trucks, setTruckPrices };
}

function useRunnerSetup() {
  const [documents, setDocuments] = useState<string[]>([]);
  const [vehicle, setVehicle] = useState({
    type: "",
    model: "",
    year: "",
    registration: "",
    photo: false,
  });
  const [bankSuffix, setBankSuffix] = useState("");
  const [bankPreview, setBankPreview] = useState(false);
  const [standards, setStandards] = useState(false);
  const [consent, setConsent] = useState(false);
  return {
    documents,
    markDocument: (name: string) =>
      setDocuments((previous) => (previous.includes(name) ? previous : [...previous, name])),
    vehicle,
    updateVehicle: (fields: Partial<typeof vehicle>) => setVehicle((v) => ({ ...v, ...fields })),
    bankPreview,
    setBankPreview,
    bankSuffix,
    setBankSuffix,
    standards,
    setStandards,
    consent,
    setConsent,
  };
}
function useBusinessWorkspace() {
  const [batch, setBatch] = useState<BatchDraft>(NEW_BATCH);
  const [company, saveCompany] = useState(BUSINESS_PROFILE);
  return {
    batch,
    updateBatch: (fields: Partial<BatchDraft>) => setBatch((d) => ({ ...d, ...fields })),
    resetBatch: () => setBatch(NEW_BATCH),
    company,
    saveCompany,
    businessRates: BUSINESS_RATES,
  };
}
type Store = {
  account: Account;
  loadingJobs: boolean;
  platformFeePercent: number;
  helperFee: number;
  waitForBooking: (id: string) => Promise<boolean>;
  saveWorkspace: (fields: typeof BUSINESS_PROFILE) => Promise<void>;
  locationFor: (runner?: string) => typeof NEARBY_RUNNERS;
  rates: Record<ServiceType, number[]>;
} & ReturnType<typeof useBusinessWorkspace> &
  ReturnType<typeof useRunnerSetup> &
  ReturnType<typeof useBookingDetails> & {
    places: typeof PLACES;
    packages: typeof PACKAGES;
    transactions: typeof TRANSACTIONS;
    setPhone: (phone: string) => Promise<boolean>;
    rides: typeof RIDES;
    errands: typeof ERRANDS;
    stops: Stops;
    setStops: (stops: Stops) => void;
    ride: Ride;
    setRide: (ride: Ride) => void;
    errand: Errand;
    setErrand: (errand: Errand) => void;
    home: typeof HOME_LOCATION;
    nearbyRunners: typeof NEARBY_RUNNERS;
    services: typeof SERVICES;
    selectedService: ServiceType | null;
    selectService: (service: ServiceType) => void;
    role: Role;
    user: User;
    setRole: (role: Role) => void;
    jobs: Job[];
    bookJob: (draft: JobDraft) => string;
    advanceJob: (id: string, expected: Job["status"]) => Promise<boolean | undefined>;
    passJob: (id: string) => void;
    cancelJob: (id: string) => void;
    statusLabels: typeof STATUS_LABEL;
    performance: typeof PERFORMANCE;
    online: boolean;
    setOnline: (value: boolean) => void;
    approval: "approved" | "pending_verification" | "in_progress";
    setApproval: (value: "approved" | "pending_verification") => void;
    pendingJobs: Job[];
    history: typeof HISTORY;
    offered: ServiceType[];
    toggleOffered: (id: ServiceType) => void;
    rideCategories: string[];
    toggleRide: (id: string) => void;
    runnerCompleted: Job[];
    rateJob: (id: string, stars: number) => Promise<boolean | undefined>;
  };

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const account = useAccount();
  return (
    <Workspace
      key={account.session?.user.id ?? (account.mockSignedIn ? "demo" : "signed-out")}
      account={account}
    >
      {children}
    </Workspace>
  );
}
function Workspace({ account, children }: { account: Account; children: ReactNode }) {
  const profile = account.profile;
  const path = usePathname();
  const { id: routeId } = useGlobalSearchParams<{ id?: string }>();
  const openJobId =
    /tracking|active-job|matching-runner|incoming-job|scheduled-booking|rate-runner/.test(path) &&
    typeof routeId === "string" &&
    /^[A-Za-z0-9_-]+$/.test(routeId)
      ? routeId
      : undefined;
  const businessWorkspace = useBusinessWorkspace();
  const runnerSetup = useRunnerSetup();
  const bookingDetails = useBookingDetails();
  const [mockRole, setMockRole] = useState<Role>("customer");
  const [online, setOnline] = useState(false);
  const [offered, setOffered] = useState<ServiceType[]>(["ride", "errand", "truck", "delivery"]);
  const [rideCategories, setRideCategories] = useState<string[]>(RIDES.map((r) => r.label));
  const [passed, setPassed] = useState<string[]>([]);
  const [approval, setLocalApproval] = useState<
    "approved" | "pending_verification" | "in_progress"
  >(db ? "in_progress" : "approved");
  const [mockUsers, setMockUsers] = useState(USERS);
  const [savedPhone, setSavedPhone] = useState<string | null>(null);
  const [stops, setStops] = useState<Stops>({ pickup: PLACES[0], destination: null });
  const [ride, setRide] = useState<Ride>(RIDES[0]);
  const [errand, setErrand] = useState<Errand>(ERRANDS[0]);
  const [selectedService, selectService] = useState<ServiceType | null>(null);
  const [jobs, setJobs] = useState<Job[]>(db ? [] : SAMPLE_JOBS);

  const role = profile?.primary_role ?? mockRole;
  const user = profile
    ? {
        email: profile.email.trim().toLowerCase(),
        name: profile.display_name || profile.email,
        phone: savedPhone ?? profile.phone ?? "",
      }
    : mockUsers[role];
  const [locations, setLocations] = useState<typeof NEARBY_RUNNERS>([]);
  const [platformFeePercent, setPlatformFeePercent] = useState(33.33),
    [helperFee, setHelperFee] = useState(80);
  const [rates, setRates] = useState<Record<ServiceType, number[]>>({
    ...BUSINESS_RATES,
    ride: [30, 12],
  });
  const [loadingJobs, setLoadingJobs] = useState(!!db);
  const rows = useRef(new Map<string, JobRow>());
  const pending = useRef(new Map<string, Job>());
  const writes = useRef(new Map<string, Promise<boolean>>());
  const busy = useRef(new Set<string>());
  const revision = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      revision.current++;
    };
  }, []);
  function report(error: unknown) {
    if (mounted.current)
      Alert.alert(
        "Lotto Runners",
        error && typeof error === "object" && "message" in error
          ? String(error.message)
          : "Could not sync changes.",
      );
  }
  const loadJobs = useCallback(async () => {
    if (!db || !profile) return;
    const ticket = ++revision.current;
    try {
      let result = await db
        .from("marketplace_jobs")
        .select("id,payload,updated_at")
        .order("updated_at", { ascending: false });
      if (
        result.error &&
        (["42P17", "42501", "PGRST117", "PGRST105", "PGRST301"].includes(result.error.code) ||
          result.status === 405 ||
          /permission denied|method not allowed/i.test(result.error.message))
      ) {
        result = await db.rpc("fetch_marketplace_jobs_feed");
      }
      if (result.error) throw result.error;
      if (!mounted.current || ticket !== revision.current) return;
      const fresh = (result.data ?? []) as JobRow[];
      const email = profile.email.trim().toLowerCase();
      const visible = fresh.flatMap((row) => {
        const [job] = fromPayload(row);
        if (!job) return [];
        if (profile.primary_role === "customer" || profile.primary_role === "business") {
          if (
            job.customer !== email ||
            Boolean(job.batch) !== (profile.primary_role === "business")
          )
            return [];
        }
        return [{ row, job }];
      });
      rows.current = new Map(visible.map(({ row }) => [row.id, row]));
      setJobs([
        ...pending.current.values(),
        ...visible.filter(({ job }) => !pending.current.has(job.id)).map(({ job }) => job),
      ]);
    } catch (error) {
      if (ticket === revision.current) report(error);
    } finally {
      if (mounted.current && ticket === revision.current) setLoadingJobs(false);
    }
  }, [profile]);
  useEffect(() => {
    if (!db || !profile) return;
    let active = true;
    const client = db;
    async function refresh() {
      if (active) await loadJobs();
    }
    const tracking =
      /dashboard|tracking|active-job|matching-runner|incoming-job|scheduled-booking|rate-runner|activity|^\/$/.test(
        path,
      );
    const channel = tracking
      ? client
          .channel(["mobile-jobs", profile.email, path, openJobId ?? "feed"].join(":"))
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "marketplace_jobs",
              ...(openJobId ? { filter: "id=eq." + openJobId } : {}),
            },
            () => {
              void refresh();
            },
          )
          .subscribe((status) => {
            if (status === "SUBSCRIBED") void refresh();
          })
      : null;
    void refresh();
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void refresh();
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
      if (channel) void client.removeChannel(channel);
    };
  }, [profile, path, openJobId, loadJobs]);
  useEffect(() => {
    if (!db || !profile) return;
    let active = true;
    const client = db;
    const applyLocations = async () => {
      const { data, error } = await client.from("runner_locations").select("runner_id,lat,lng");
      if (active && data && !error)
        setLocations(
          data
            .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng))
            .map((r) => ({
              name: String(r.runner_id).toLowerCase(),
              point: { lat: r.lat, lng: r.lng },
            })),
        );
    };
    void applyLocations();
    const subscription = client
      .channel("mobile-locations-" + profile.email)
      .on("postgres_changes", { event: "*", schema: "public", table: "runner_locations" }, () => {
        void applyLocations();
      })
      .subscribe();
    void client
      .from("app_config")
      .select("value")
      .eq("key", "marketplace_pricing")
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data?.value) return;
        let config;
        try {
          config = typeof data.value === "string" ? JSON.parse(data.value) : data.value;
        } catch {
          return;
        }
        if (!config || typeof config !== "object") return;
        if (
          Number.isFinite(config.platformFeePercent) &&
          config.platformFeePercent >= 0 &&
          config.platformFeePercent <= 100
        )
          setPlatformFeePercent(config.platformFeePercent);
        if (Number.isFinite(config.truckExtraHelperFee) && config.truckExtraHelperFee >= 0)
          setHelperFee(config.truckExtraHelperFee);
        if (config.truckSizeBase)
          bookingDetails.setTruckPrices(
            Object.fromEntries(
              TRUCKS.filter(
                (t) =>
                  Number.isFinite(config.truckSizeBase[t.id]) && config.truckSizeBase[t.id] >= 0,
              ).map((t) => [t.id, config.truckSizeBase[t.id]]),
            ),
          );
        setRates((previous) => {
          const next = { ...previous };
          for (const key of Object.keys(previous) as ServiceType[]) {
            if (Number.isFinite(config[key]?.baseFare) && Number.isFinite(config[key]?.perKm))
              next[key] = [config[key].baseFare, config[key].perKm];
          }
          return next;
        });
      });
    setLocalApproval(
      profile.runner_status === "approved"
        ? "approved"
        : profile.runner_status === "pending_verification"
          ? "pending_verification"
          : "in_progress",
    );
    if (profile.ride_categories?.length)
      setRideCategories(
        RIDES.filter((r) => profile.ride_categories!.includes(r.id)).map((r) => r.label),
      );
    const docs = profile.documents ?? {};
    businessWorkspace.saveCompany({
      company: docs.business_company ?? profile.display_name ?? "",
      billingEmail: docs.business_billing_email ?? profile.email,
      costCenter: docs.business_cost_center ?? "",
      policy: docs.business_policy ?? "",
    });
    return () => {
      active = false;
      void client.removeChannel(subscription);
    };
  }, [profile]);
  function setRole(next: Role) {
    if (!devAutoLogin) return;
    if (db) void account.signSeed(next);
    else {
      setMockRole(next);
      account.setMockSignedIn(true);
    }
  }
  const nextJob = useRef(SAMPLE_JOBS.length + 1);
  function bookJob(draft: JobDraft) {
    if (!account.signedIn || (role !== "business" && role !== "customer"))
      throw new Error("Sign in to book.");
    const id = db
      ? "job-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2)
      : "job-" + nextJob.current++;
    const job: Job = {
      ...draft,
      id,
      customer: user.email,
      customerPhone: user.phone,
      createdAt: Date.now(),
      fareNad: draft.fareNad ?? rates[draft.service][0],
      status: "pending",
    };
    setJobs((list) => [job, ...list]);
    if (db) {
      pending.current.set(id, job);
      const payload = newPayload(job, user, role);
      const write = (async () => {
        try {
          const { error } = await db.from("marketplace_jobs").insert({ id, payload });
          if (error) throw error;
          return true;
        } catch (error) {
          report(error);
          setJobs((list) => list.filter((j) => j.id !== id));
          return false;
        } finally {
          pending.current.delete(id);
          if (mounted.current) await loadJobs();
        }
      })();
      writes.current.set(id, write);
      void write.finally(() => writes.current.delete(id));
    }
    return id;
  }
  async function change(job: Job, patch: Partial<Job>, accept = false) {
    if (!db) {
      setJobs((list) =>
        list.map((j) => (j.id === job.id && j.status === job.status ? { ...j, ...patch } : j)),
      );
      return true;
    }
    if (busy.current.has(job.id)) return false;
    busy.current.add(job.id);
    try {
      if (accept) {
        const result = await db.rpc("accept_marketplace_job", {
          p_job_id: job.id,
          p_runner_name: user.name,
          p_runner_phone: user.phone || null,
        });
        if (result.error || !result.data)
          throw result.error ?? new Error("Job is no longer available.");
      } else {
        const row = rows.current.get(job.id);
        if (!row || row.payload.status !== job.status)
          throw new Error("Job changed. Refresh and try again.");
        const payload = { ...row.payload };
        if (patch.status) payload.status = patch.status;
        if (patch.completedAt) payload.completedAt = patch.completedAt;
        if (patch.rating) payload.rating = patch.rating;
        if (job.status === "in_progress" && payload.batchStops) {
          const i = job.stopIndex ?? 0;
          payload.batchStops = payload.batchStops.map((s, n) =>
            n === i ? { ...s, completedAt: Date.now() } : s,
          );
          if (patch.stopIndex != null) {
            payload.currentStopIndex = patch.stopIndex;
            const next = payload.batchStops[patch.stopIndex];
            payload.dropoffAddress = next.address;
            payload.dropoff = next.coord;
          }
        }
        const { error, data } = await db
          .from("marketplace_jobs")
          .update({ payload, updated_at: new Date().toISOString() })
          .eq("id", job.id)
          .eq("updated_at", row.updated_at)
          .select("id")
          .maybeSingle();
        if (error || !data) throw error ?? new Error("Job changed. Refresh and try again.");
      }
      return true;
    } catch (error) {
      report(error);
      return false;
    } finally {
      if (mounted.current) await loadJobs();
      busy.current.delete(job.id);
    }
  }
  async function advanceJob(id: string, expected: Job["status"]) {
    const job = jobs.find((j) => j.id === id);
    if (!job || job.status !== expected || role !== "runner" || approval !== "approved") return;
    if (expected === "pending") {
      if (
        !online ||
        job.runner ||
        jobs.some(
          (j) => j.runner === user.email && !["completed", "cancelled"].includes(j.status),
        ) ||
        busy.current.size
      )
        return;
      return change(
        job,
        { status: "accepted", runner: user.email, runnerName: user.name, runnerPhone: user.phone },
        true,
      );
    }
    const next = NEXT_STATUS[expected];
    if (!next || job.runner !== user.email) return;
    const index = (job.stopIndex ?? 0) + 1;
    if (next === "completed" && job.dropoffs && index < job.dropoffs.length) {
      return change(job, { status: "en_route", stopIndex: index, to: job.dropoffs[index] });
    }
    return change(job, {
      status: next,
      completedAt: next === "completed" ? Date.now() : undefined,
    });
  }
  function cancelJob(id: string) {
    const job = jobs.find((j) => j.id === id);
    if (
      job?.customer === user.email &&
      job.status === "pending" &&
      (role === "customer" || role === "business")
    )
      return change(job, { status: "cancelled" });
  }
  async function rateJob(id: string, stars: number) {
    const job = jobs.find((j) => j.id === id);
    if (
      job?.customer === user.email &&
      role === "customer" &&
      job.status === "completed" &&
      Number.isInteger(stars) &&
      stars >= 1 &&
      stars <= 5
    )
      return change(job, { rating: stars });
  }
  async function setPhone(phone: string) {
    if (!db) {
      setMockUsers((old) => ({ ...old, [role]: { ...old[role], phone } }));
      return true;
    }
    const { error } = await db
      .from("profiles")
      .update({ phone })
      .eq("id", account.session?.user.id)
      .select("id")
      .single();
    if (error) {
      report(error);
      return false;
    }
    setSavedPhone(phone);
    return true;
  }
  function setApproval(value: "pending_verification" | "approved") {
    if (!db) {
      setLocalApproval(value);
      return;
    }
    if (value !== "pending_verification" || role !== "runner" || runnerSetup.documents.length)
      return;
    void db
      .rpc("update_my_runner_status", { p_runner_status: value })
      .then(({ error }) => (error ? report(error) : setLocalApproval(value)));
  }
  async function saveWorkspace(fields: typeof BUSINESS_PROFILE) {
    if (db) {
      if (role !== "business" || !account.session) throw new Error("Sign in as a business.");
      const uid = account.session.user.id;
      const { data, error } = await db
        .from("profiles")
        .select("documents,updated_at")
        .eq("id", uid)
        .single();
      if (error) throw error;
      const documents = {
        ...data.documents,
        business_company: fields.company,
        business_billing_email: fields.billingEmail,
        business_cost_center: fields.costCenter,
        business_policy: fields.policy,
      };
      const result = await db
        .from("profiles")
        .update({ display_name: fields.company, documents, updated_at: new Date().toISOString() })
        .eq("id", uid)
        .eq("updated_at", data.updated_at)
        .select("id")
        .single();
      if (result.error)
        throw new Error("Could not save the business profile. Refresh and try again.");
    }
    businessWorkspace.saveCompany(fields);
  }
  const markers = db ? locations : NEARBY_RUNNERS;
  return (
    <StoreContext.Provider
      value={{
        ...businessWorkspace,
        saveWorkspace,
        businessRates: rates,
        account,
        loadingJobs,
        platformFeePercent,
        helperFee,
        waitForBooking: (id) => writes.current.get(id) ?? Promise.resolve(true),
        rates,
        locationFor: (id) =>
          db ? locations.filter((l) => l.name === id) : NEARBY_RUNNERS.slice(0, 1),
        ...runnerSetup,
        ...bookingDetails,
        places: PLACES,
        rides: RIDES,
        errands: ERRANDS,
        stops,
        setStops,
        ride,
        setRide,
        errand,
        setErrand,
        home: HOME_LOCATION,
        nearbyRunners: markers,
        services: SERVICES,
        selectedService,
        selectService,
        role,
        user,
        packages: PACKAGES,
        transactions: db ? [] : TRANSACTIONS,
        setPhone,
        setRole,
        jobs,
        bookJob,
        advanceJob,
        passJob: (id) => setPassed((list) => [...list, id]),
        cancelJob,
        statusLabels: STATUS_LABEL,
        performance: db ? [] : PERFORMANCE,
        online,
        history: db ? [] : HISTORY,
        offered,
        rideCategories,
        toggleOffered: (id) =>
          setOffered((list) =>
            list.includes(id)
              ? list.length === 1
                ? list
                : list.filter((x) => x !== id)
              : [...list, id],
          ),
        toggleRide: async (id) => {
          const next = rideCategories.includes(id)
            ? rideCategories.filter((label) => label !== id)
            : [...rideCategories, id];
          if (!next.length || role !== "runner") return;
          if (db) {
            if (busy.current.has("ride-categories")) return;
            busy.current.add("ride-categories");
            try {
              const result = await db
                .from("profiles")
                .update({
                  ride_categories: RIDES.filter((ride) => next.includes(ride.label)).map(
                    (ride) => ride.id,
                  ),
                })
                .eq("id", account.session?.user.id)
                .select("id")
                .single();
              if (result.error) throw result.error;
            } catch (error) {
              report(error);
              return;
            } finally {
              busy.current.delete("ride-categories");
            }
          }
          setRideCategories(next);
        },
        setOnline,
        approval,
        setApproval,
        pendingJobs: jobs.filter(
          (j) =>
            !j.runner &&
            !passed.includes(j.id) &&
            offered.includes(j.service) &&
            (j.service !== "ride" || !j.variant || rideCategories.includes(j.variant)) &&
            j.status === "pending" &&
            (!j.scheduledAt || j.scheduledAt <= Date.now()),
        ),
        runnerCompleted: jobs.filter((j) => j.runner === user.email && j.status === "completed"),
        rateJob,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside StoreProvider");
  return store;
}

import { useNetwork } from "./network";
import { useRunnerEvidence, documentSlots, evidencePath } from "./private-images";
import { currentPickup, useRunnerLocation } from "./location";
import { WINDHOEK } from "./data";
import * as mock from "./mock";
import { useWorkspaceData } from "./workspace-data";
import {
  createContext,
  useContext,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  NEW_BATCH,
  type BatchDraft,
  RIDES,
  ERRANDS,
  type Stops,
  type Ride,
  type Errand,
  NEXT_STATUS,
  STATUS_LABEL,
  SERVICES,
  type Job,
  type JobDraft,
  type Role,
  type ServiceType,
  type User,
} from "./data";

import { TRUCKS, EMPTY_DETAILS, type BookingDetails } from "./data";
import { AppState } from "react-native";
import { reportError } from "./report";
import { useGlobalSearchParams } from "expo-router";
import { db } from "./supabase";
import { usePricing } from "./pricing";
import { useAccount, type Account } from "./account";
import { fromPayload, jobOwnerFilter, newPayload, type JobRow } from "./jobs";
import { debounce } from "./list-utils";
import { devAutoLogin } from "./dev-session";
import { createBusinessBatchKey } from "./business-batch";
import { submitBooking } from "./booking-submit";
type Approval = "approved" | "pending_verification" | "in_progress" | "rejected" | "suspended";
function useBookingDetails() {
  const [truckPrices, setTruckPrices] = useState<Record<string, number>>({});
  const trucks = useMemo(
    () =>
      TRUCKS.map((t) => ({ ...t, base: truckPrices[t.id] ?? (db ? 0 : mock.TRUCK_BASE[t.id]) })),
    [truckPrices],
  );
  const [details, setDetails] = useState(EMPTY_DETAILS);
  const [truckId, setTruckId] = useState<string>(TRUCKS[0].id);
  const truck = trucks.find((t) => t.id === truckId) ?? trucks[0];
  const setTruck = (selected: typeof truck) => setTruckId(selected.id);
  const updateDetails = (patch: Partial<BookingDetails>) =>
    setDetails((previous) => ({ ...previous, ...patch }));
  return { details, updateDetails, truck, setTruck, trucks, setTruckPrices };
}

function useRunnerSetup(stored: Record<string, string> = {}) {
  const [vehicle, setVehicle] = useState({
    type: stored.mobile_type || "",
    model: stored.mobile_model || "",
    year: stored.mobile_year || "",
    registration: stored.mobile_registration || "",
  });
  const [bankSuffix, setBankSuffix] = useState(
    /^\d{4}$/.test(stored.mobile_bank_suffix ?? "") ? stored.mobile_bank_suffix : "",
  );
  const [bankPreview, setBankPreview] = useState(!!bankSuffix);
  const [standards, setStandards] = useState(stored.mobile_standards === "yes");
  const [consent, setConsent] = useState(stored.mobile_consent === "yes");
  return {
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
  const [batchKey, setBatchKey] = useState(createBusinessBatchKey);
  return {
    batch,
    batchKey,
    updateBatch: (fields: Partial<BatchDraft>) => setBatch((d) => ({ ...d, ...fields })),
    resetBatch: () => {
      setBatch(NEW_BATCH);
      setBatchKey(createBusinessBatchKey());
    },
  };
}
type Store = ReturnType<typeof useWorkspace>;
const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const account = useAccount();
  return (
    <Workspace
      key={
        account.profile
          ? account.profile.id + ":" + account.profile.activeRole
          : account.session
            ? "loading-profile"
            : account.mockSignedIn
              ? "demo"
              : "signed-out"
      }
      account={account}
    >
      {children}
    </Workspace>
  );
}
function Workspace({ account, children }: { account: Account; children: ReactNode }) {
  const value = useWorkspace(account);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
function useWorkspace(account: Account) {
  const profile = account.profile;
  const { online: networkOnline } = useNetwork();
  const previousOnline = useRef(networkOnline);
  const reconnectActions = useRef({ refreshProfile: account.refreshProfile, loadJobs: () => {} });
  const { id } = useGlobalSearchParams<{ id?: string }>();
  const openJobId = useRef<string | undefined>(undefined);
  openJobId.current = typeof id === "string" ? id : undefined;
  const businessWorkspace = useBusinessWorkspace();
  const remote = useWorkspaceData(profile);
  const runnerSetup = useRunnerSetup(profile?.documents);
  const evidence = useRunnerEvidence(profile?.activeRole === "runner" ? profile.id : undefined);
  const bookingDetails = useBookingDetails();
  const [mockRole, setMockRole] = useState<Role>("customer");
  const [online, setOnline] = useState(false);
  const [offered, setOffered] = useState<ServiceType[]>(() => {
    const all = Object.keys(SERVICES) as ServiceType[];
    const stored = profile?.documents?.mobile_services;
    const enabled =
      typeof stored === "string" ? all.filter((id) => stored.split(",").includes(id)) : [];
    return enabled.length ? enabled : all;
  });
  const [rideCategories, setRideCategories] = useState<string[]>(RIDES.map((r) => r.label));
  const offerDeadlines = useRef(new Map<string, number>());
  const offerDeadline = useCallback((id: string) => {
    let expires = offerDeadlines.current.get(id);
    if (expires === undefined) {
      expires = Date.now() + 60000;
      offerDeadlines.current.set(id, expires);
    }
    return expires;
  }, []);
  const [passed, setPassed] = useState<string[]>([]);
  const [approval, setLocalApproval] = useState<Approval>(db ? "in_progress" : "approved");
  const [mockUsers, setMockUsers] = useState(() => (db ? null : mock.USERS));
  const [savedPhone, setSavedPhone] = useState<string | null>(null);
  const [stops, setStops] = useState<Stops>({
    pickup: db ? null : mock.PLACES[0],
    destination: null,
  });
  const [ride, setRide] = useState<Ride>(RIDES[0]);
  const [errand, setErrand] = useState<Errand>(ERRANDS[0]);
  const [selectedService, selectService] = useState<ServiceType | null>(null);
  const [jobs, setJobs] = useState<Job[]>(db ? [] : mock.SAMPLE_JOBS);
  const [offers, setOffers] = useState<Job[]>([]);

  const role = profile?.activeRole ?? mockRole;
  const user = profile
    ? {
        email: profile.email.trim().toLowerCase(),
        name: profile.display_name || profile.email,
        phone: savedPhone ?? profile.phone ?? "",
      }
    : (mockUsers?.[role] ?? { email: "", name: "", phone: "" });
  const activeRunnerJob =
    role === "runner" &&
    jobs.find(
      (j) => j.runner === user.email && !["pending", "cancelled", "completed"].includes(j.status),
    );
  const publishing = useRunnerLocation(
    profile && activeRunnerJob ? user.email : null,
    activeRunnerJob ? activeRunnerJob.id : undefined,
  );
  const [locationState, setLocationState] = useState({ loading: !!db, error: "" });
  const [locationAttempt, retryLocations] = useState(0);
  const [locationFreshnessSeconds, setLocationFreshnessSeconds] = useState(60);
  const trackedJobIds = JSON.stringify(
    jobs
      .filter((job) => job.runner && ["accepted", "en_route", "arrived", "in_progress"].includes(job.status))
      .map((job) => job.id)
      .sort(),
  );
  const [locations, setLocations] = useState<
    ((typeof mock.NEARBY_RUNNERS)[number] & { jobId: string; updatedAt: number })[]
  >([]);
  const { rates, platformFeePercent, helperFee, pricingState, eta } = usePricing(
    profile?.id,
    bookingDetails.setTruckPrices,
  );
  const [jobsError, setJobsError] = useState("");
  const [loadingJobs, setLoadingJobs] = useState(!!db);
  const rows = useRef(new Map<string, JobRow>());
  const pending = useRef(new Map<string, Job>());
  const writes = useRef(new Map<string, Promise<boolean>>());
  const busy = useRef(new Set<string>());
  const revision = useRef(0);
  const lastJobsFetch = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      revision.current++;
    };
  }, []);
  function report(error: unknown) {
    reportError(error, "store");
  }
  const loadJobs = useCallback(async () => {
    if (!db || !profile) return;
    const ticket = ++revision.current;
    try {
      const email = profile.email.trim().toLowerCase();
      const owners = profile.activeRole === "runner" ? `payload->>runnerId.eq."${email.replace(/["\\]/g, "\\$&")}"` : jobOwnerFilter(profile.activeRole, email);
      if (profile.activeRole === "runner") {
        const offerResult = await db.rpc("pending_job_offers");
        if (offerResult.error) throw offerResult.error;
        if (mounted.current && ticket === revision.current) setOffers((offerResult.data ?? []).flatMap((o: { id: string; service_type: string; estimated_pay: number; scheduled_at: number | null }) => Object.prototype.hasOwnProperty.call(SERVICES, o.service_type) ? [{ id: o.id, service: o.service_type as ServiceType, status: "pending" as const, from: "", to: "", fareNad: Number(o.estimated_pay) || 0, scheduledAt: o.scheduled_at ?? undefined }] : []));
      }
      const query = db.from("marketplace_jobs").select("id,payload,updated_at");
      let result = await (owners ? query.or(owners) : query).order("updated_at", {
        ascending: false,
      });
      if (
        result.error &&
        (["42P17", "42501", "PGRST117", "PGRST105", "PGRST301"].includes(result.error.code) ||
          result.status === 405 ||
          /permission denied|method not allowed/i.test(result.error.message))
      ) {
        const feed = db.rpc("fetch_marketplace_jobs_feed");
        result = await (owners ? feed.or(owners) : feed);
      }
      if (result.error) throw result.error;
      if (!mounted.current || ticket !== revision.current) return;
      setJobsError("");
      lastJobsFetch.current = Date.now();
      const fresh = (result.data ?? []) as JobRow[];
      const visible = fresh.flatMap((row) => {
        const job = fromPayload(row);
        if (!job) return [];
        if (profile.activeRole === "customer" || profile.activeRole === "business") {
          if (job.customer !== email || Boolean(job.batch) !== (profile.activeRole === "business"))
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
      if (mounted.current && ticket === revision.current) setJobsError("Could not load jobs.");
    } finally {
      if (mounted.current && ticket === revision.current) setLoadingJobs(false);
    }
  }, [profile]);
  reconnectActions.current = { refreshProfile: account.refreshProfile, loadJobs };
  useEffect(() => {
    const reconnected = !previousOnline.current && networkOnline;
    previousOnline.current = networkOnline;
    if (!reconnected) return;
    const timer = setTimeout(() => {
      reconnectActions.current.refreshProfile();
      void reconnectActions.current.loadJobs();
    }, 1000);
    return () => clearTimeout(timer);
  }, [networkOnline]);
  useEffect(() => {
    if (!db || !profile) return;
    let active = true;
    const client = db;
    async function refresh() {
      if (active) await loadJobs();
    }
    let connected = false;
    const scheduleRefresh = debounce(() => { void refresh(); }, 300);
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      void refresh();
    };
    const fallback = setTimeout(start, 3000);
    const channel = client
      .channel("mobile-jobs-" + profile.id)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "marketplace_jobs" },
        (event) => {
          // Refresh the feed too: offers and assignments can change while another job is open.
          if (
            openJobId.current &&
            event.eventType === "DELETE" &&
            event.old.id === openJobId.current
          )
            setJobs((list) => list.filter((job) => job.id !== event.old.id));
          scheduleRefresh();
        },
      )
      .subscribe((status) => {
        connected = status === "SUBSCRIBED";
        if (connected) start();
      });
    const timer = setInterval(() => {
      if (!connected && AppState.currentState === "active") void refresh();
    }, 30000);
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active" && Date.now() - lastJobsFetch.current > 15000) void refresh();
    });
    return () => {
      active = false;
      clearTimeout(fallback);
      scheduleRefresh.cancel();
      clearInterval(timer);
      appState.remove();
      if (channel) void client.removeChannel(channel);
    };
  }, [profile, loadJobs]);
  useEffect(() => {
    if (!db || !profile) return;
    const jobIds = JSON.parse(trackedJobIds) as string[];
    setLocations([]);
    if (!jobIds.length) {
      setLocationState({ loading: false, error: "" });
      return;
    }
    let active = true;
    const client = db;
    let version = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const applyLocations = async () => {
      const snapshot = ++version;
      const { data, error } = await client
        .from("runner_locations")
        .select("runner_id,job_id,lat,lng,recorded_at")
        .in("job_id", jobIds);
      if (!active || version !== snapshot) return;
      setLocationState({ loading: false, error: error ? "Could not load runner locations." : "" });
      setLocations(
          (data ?? [])
            .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng) && Number.isFinite(Date.parse(r.recorded_at)))
            .map((r) => ({
              jobId: String(r.job_id),
              updatedAt: Date.parse(r.recorded_at),
              name: String(r.runner_id).toLowerCase(),
              point: { lat: r.lat, lng: r.lng },
            })),
      );
    };
    setLocationState({ loading: true, error: "" });
    void client.rpc("get_effective_platform_policy").then(({ data }) => {
      const seconds = data?.values?.locationFreshnessSeconds;
      if (active && Number.isInteger(seconds) && seconds >= 15 && seconds <= 300)
        setLocationFreshnessSeconds(seconds);
    });
    void applyLocations();
    const poll = setInterval(() => {
      if (AppState.currentState === "active") void applyLocations();
    }, 20000);
    const subscription = client
      .channel("mobile-locations-" + profile.email)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "runner_locations" },
        () => {
          if (!active) return;
          if (!timer)
            timer = setTimeout(() => {
              timer = undefined;
              void applyLocations();
            }, 3000);
        },
      )
      .subscribe();
    return () => {
      active = false;
      clearTimeout(timer);
      clearInterval(poll);
      void client.removeChannel(subscription);
    };
  }, [profile, locationAttempt, trackedJobIds]);
  useEffect(() => {
    if (!profile) return;
    setLocalApproval(
      profile.runner_status === "approved"
        ? "approved"
        : profile.runner_status === "pending_verification" ||
            profile.runner_status === "rejected" ||
            profile.runner_status === "suspended"
          ? profile.runner_status
          : "in_progress",
    );
    if (profile.ride_categories?.length)
      setRideCategories(
        RIDES.filter((r) => profile.ride_categories!.includes(r.id)).map((r) => r.label),
      );
  }, [profile?.runner_status, profile?.ride_categories]);
  function setRole(next: Role) {
    if (devAutoLogin && !db && account.mockSignedIn) setMockRole(next);
  }
  const nextJob = useRef(db ? 0 : mock.SAMPLE_JOBS.length + 1);
  function pendingJob(draft: JobDraft, id: string): Job {
    return {
      ...draft,
      id,
      customer: user.email,
      customerPhone: user.phone,
      createdAt: Date.now(),
      fareNad: draft.fareNad ?? rates[draft.service][0],
      status: "pending",
    };
  }
  async function submitBusinessBatch(draft: JobDraft, key: string) {
    if (!account.signedIn || role !== "business") throw new Error("Sign in as a business to book.");
    const job = pendingJob(draft, key);
    if (!db) {
      setJobs((list) => list.some((existing) => existing.id === key) ? list : [job, ...list]);
      return key;
    }
    const { data, error } = await db.rpc("submit_business_batch", {
      p_batch_key: key,
      p_payload: newPayload(job, user, role),
    }).single<JobRow>();
    const saved = data && fromPayload(data);
    if (error || !saved) throw new Error("Could not save this batch. Try again.");
    rows.current.set(saved.id, data);
    setJobs((list) => [saved, ...list.filter((existing) => existing.id !== saved.id)]);
    return saved.id;
  }
  async function bookJob(draft: JobDraft, id: string, confirmedFare?: number) {
    if (!account.signedIn || (role !== "business" && role !== "customer"))
      throw new Error("Sign in to book.");
    const job = pendingJob(draft, id);
    setJobs((list) => [job, ...list.filter((j) => j.id !== id)]);
    if (!db) return id;
    pending.current.set(id, job);
    try {
      const payload = newPayload(job, user, role);
      const saved = await submitBooking(async (name, body) => {
        const result = await db!.rpc(name, { p_payload: body });
        return { data: result.data, error: result.error };
      }, payload, confirmedFare);
      const row = { id, payload: saved, updated_at: new Date().toISOString() } as JobRow;
      const mapped = fromPayload(row);
      if (!mapped) throw new Error("Invalid booking response");
      rows.current.set(id, row);
      setJobs((list) => [mapped, ...list.filter((j) => j.id !== id)]);
      return id;
    } catch (error) {
      setJobs((list) => list.filter((j) => j.id !== id));
      throw error;
    } finally {
      pending.current.delete(id);
    }
  }
  async function change(job: Job, patch: Partial<Job>, accept = false, reason?: string) {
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
        if (reason) Object.assign(payload, { reason });
        if (patch.arrivedAt) payload.arrivedAt = patch.arrivedAt;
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
      if (accept) throw error;
      return false;
    } finally {
      if (mounted.current) await loadJobs();
      busy.current.delete(job.id);
    }
  }
  async function advanceJob(id: string, expected: Job["status"]) {
    const job = (expected === "pending" ? (db ? offers : jobs) : jobs).find((j) => j.id === id);
    if (!networkOnline) throw new Error("network offline");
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
      arrivedAt: next === "arrived" ? Date.now() : job.arrivedAt,
      completedAt: next === "completed" ? Date.now() : undefined,
    });
  }
  async function releaseJob(id: string, reason: string) {
    if (!networkOnline) throw new Error("network offline");
    if (!reason.trim()) throw new Error("invalid_transition");
    if (!db) return false;
    const result = await db.rpc("release_marketplace_job", { p_job_id: id, p_reason: reason.trim() });
    if (result.error) throw result.error;
    await loadJobs();
    return true;
  }
  function cancelJob(id: string, reason?: string) {
    const job = jobs.find((j) => j.id === id);
    if (
      job?.customer === user.email &&
      (["pending", "accepted", "en_route", "arrived"].includes(job.status)) &&
      (role === "customer" || role === "business")
    )
      return change(job, { status: "cancelled" }, false, reason);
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
      setMockUsers((old) => (old ? { ...old, [role]: { ...old[role], phone } } : null));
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
  async function saveRunnerMetadata(fields: Record<string, string>) {
    if (!db) return;
    if (!profile || profile.activeRole !== "runner") throw Error("Sign in as a runner.");
    const row = await db
      .from("profiles")
      .select("documents,updated_at")
      .eq("id", profile.id)
      .single();
    if (row.error) throw Error("Could not read your runner profile.");
    const documents = { ...row.data.documents, ...fields };
    const updated = await db
      .from("profiles")
      .update({ documents, updated_at: new Date().toISOString() })
      .eq("id", profile.id)
      .eq("updated_at", row.data.updated_at)
      .select("id")
      .single();
    if (updated.error) throw Error("Profile changed or could not be saved. Try again.");
    account.updateRunnerProfile(profile.id, { documents });
  }
  async function submitRunnerSetup() {
    if (!db || !profile || profile.activeRole !== "runner") throw Error("Sign in as a runner.");
    const { vehicle, bankSuffix, consent, standards } = runnerSetup;
    const required = [...Object.keys(documentSlots), "vehicle"] as (
      | keyof typeof documentSlots
      | "vehicle"
    )[];
    if (
      evidence.loading ||
      evidence.error ||
      !required.every((slot) => evidence.paths.includes(evidencePath(profile.id, slot)))
    )
      throw Error("Upload each required document and the vehicle photo.");
    if (
      !vehicle.type ||
      !vehicle.model.trim() ||
      !vehicle.registration.trim() ||
      !/^\d{4}$/.test(vehicle.year) ||
      !/^\d{4}$/.test(bankSuffix) ||
      !consent ||
      !standards
    )
      throw Error("Complete the vehicle, payout reference and training steps.");
    await saveRunnerMetadata({
      mobile_type: vehicle.type,
      mobile_model: vehicle.model.trim(),
      mobile_year: vehicle.year,
      mobile_registration: vehicle.registration.trim(),
      mobile_bank_suffix: bankSuffix,
      mobile_standards: "yes",
      mobile_consent: "yes",
    });
    if (approval === "rejected") {
      const reset = await db.rpc("update_my_runner_status", { p_runner_status: "in_progress" });
      if (reset.error) throw Error("Could not reopen your application.");
    }
    const result = await db.rpc("update_my_runner_status", {
      p_runner_status: "pending_verification",
    });
    if (result.error) throw Error("Could not submit for review. Check your runner status.");
    account.updateRunnerProfile(profile.id, { runner_status: "pending_verification" });
    setLocalApproval("pending_verification");
    setOnline(false);
  }
  const markers = db ? locations : mock.NEARBY_RUNNERS;
  // A scheduled request becomes available as time passes, even on a quiet channel.
  const [scheduleTime, setScheduleTime] = useState(Date.now);
  useEffect(() => {
    const now = Date.now();
    const next = jobs.reduce(
      (soonest, job) =>
        job.status === "pending" && job.scheduledAt && job.scheduledAt > scheduleTime
          ? Math.min(soonest, job.scheduledAt)
          : soonest,
      Infinity,
    );
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(
      () => setScheduleTime(Date.now()),
      Math.max(0, Math.min(2_147_483_647, next - now)),
    );
    return () => clearTimeout(timer);
  }, [jobs, scheduleTime]);
  const pendingJobs = useMemo(
    () =>
      (db && role === "runner" ? offers : jobs).filter(
        (j) =>
          !j.runner &&
          !passed.includes(j.id) &&
          offered.includes(j.service) &&
          (j.service !== "ride" || !j.variant || rideCategories.includes(j.variant)) &&
          j.status === "pending" &&
          (db && role === "runner" || !j.scheduledAt || j.scheduledAt <= scheduleTime),
      ),
    [jobs, offers, role, passed, offered, rideCategories, scheduleTime],
  );
  const runnerCompleted = useMemo(
    () => jobs.filter((j) => j.runner === user.email && j.status === "completed"),
    [jobs, user.email],
  );
  return useMemo(
    () => ({
      ...businessWorkspace,
      ...remote,
      account,
      loadingJobs,
      jobsError,
      retryJobs: loadJobs,
      pricingState,
      eta,
      platformFeePercent,
      helperFee,
      waitForBooking: (id: string) => writes.current.get(id) ?? Promise.resolve(true),
      rates,
      locationFor: (jobId: string, runnerId?: string, since = 0) =>
        db
          ? locations.filter((l) => l.jobId === jobId && l.name === runnerId?.toLowerCase() && l.updatedAt >= since)
          : mock.NEARBY_RUNNERS.slice(0, 1).map((loc) => ({ ...loc, jobId, updatedAt: 0 })),
      locationFreshnessSeconds,
      ...runnerSetup,
      ...bookingDetails,
      places: remote.saved.data,
      rides: RIDES,
      errands: ERRANDS,
      stops,
      setStops,
      ride,
      setRide,
      errand,
      setErrand,
      home: { point: WINDHOEK },
      locationState: { ...locationState, retry: () => retryLocations((n) => n + 1) },
      nearbyRunners: markers,
      currentPickup,
      publishing,
      services: SERVICES,
      selectedService,
      selectService,
      role,
      user,
      packages: remote.plans.data,
      transactions: remote.wallet.data,
      setPhone,
      setRole,
      jobs,
      bookJob,
      submitBusinessBatch,
      advanceJob,
      passJob: (id: string) => setPassed((list) => [...list, id]),
      cancelJob,
      releaseJob,
      statusLabels: STATUS_LABEL,
      performance: db ? [] : mock.PERFORMANCE,
      online,
      history: db ? [] : mock.HISTORY,
      offered,
      rideCategories,
      toggleOffered: async (id: ServiceType) => {
        const next = offered.includes(id)
          ? offered.filter((service) => service !== id)
          : [...offered, id];
        if (!next.length) throw Error("Keep at least one service selected.");
        await saveRunnerMetadata({ mobile_services: next.join(",") });
        setOffered(next);
      },
      toggleRide: async (id: string) => {
        const next = rideCategories.includes(id)
          ? rideCategories.filter((label) => label !== id)
          : [...rideCategories, id];
        if (!next.length) throw Error("Keep at least one ride category selected.");
        if (role !== "runner") return;
        if (db) {
          if (busy.current.has("ride-categories")) return;
          busy.current.add("ride-categories");
          try {
            const result = await db
              .from("profiles")
              .update({
                updated_at: new Date().toISOString(),
                ride_categories: RIDES.filter((ride) => next.includes(ride.label)).map(
                  (ride) => ride.id,
                ),
              })
              .eq("id", account.session?.user.id)
              .select("id")
              .single();
            if (result.error) throw result.error;
            if (profile)
              account.updateRunnerProfile(profile.id, {
                ride_categories: RIDES.filter((ride) => next.includes(ride.label)).map(
                  (ride) => ride.id,
                ),
              });
          } catch {
            throw Error("Could not save ride categories.");
          } finally {
            busy.current.delete("ride-categories");
          }
        }
        setRideCategories(next);
      },
      setOnline,
      approval,
      refreshRunnerStatus: async () => {
        if (!db || !profile || profile.activeRole !== "runner") return;
        const { data, error } = await db
          .from("profiles")
          .select("runner_status")
          .eq("id", profile.id)
          .single();
        if (error) throw Error("Could not refresh your review status.");
        account.updateRunnerProfile(profile.id, { runner_status: data.runner_status });
      },
      submitRunnerSetup,
      saveRunnerMetadata,
      evidence,
      pendingJobs,
      offerDeadline,
      runnerCompleted,
      rateJob,
    }),
    [
      account,
      businessWorkspace.batch,
      businessWorkspace.batchKey,
      remote,
      evidence,
      runnerSetup.vehicle,
      runnerSetup.bankSuffix,
      runnerSetup.bankPreview,
      runnerSetup.standards,
      runnerSetup.consent,
      bookingDetails.details,
      bookingDetails.truck,
      bookingDetails.trucks,
      role,
      user.email,
      user.phone,
      user.name,
      rates,
      locations,
      locationFreshnessSeconds,
      locationState,
      publishing,
      approval,
      loadingJobs,
      jobsError,
      loadJobs,
      pricingState,
      eta,
      helperFee,
      platformFeePercent,
      stops,
      ride,
      errand,
      selectedService,
      jobs,
      online,
      offered,
      rideCategories,
      pendingJobs,
      networkOnline,
      runnerCompleted,
    ],
  );
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside StoreProvider");
  return store;
}

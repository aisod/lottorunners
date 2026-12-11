import { createContext, useContext, useRef, useState, type ReactNode } from "react";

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
function useBookingDetails() {
  const [details, setDetails] = useState(EMPTY_DETAILS);
  const [truck, setTruck] = useState<(typeof TRUCKS)[number]>(TRUCKS[0]);
  const updateDetails = (patch: Partial<BookingDetails>) =>
    setDetails((previous) => ({ ...previous, ...patch }));
  return { details, updateDetails, truck, setTruck, trucks: TRUCKS };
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
type Store = ReturnType<typeof useBusinessWorkspace> &
  ReturnType<typeof useRunnerSetup> &
  ReturnType<typeof useBookingDetails> & {
    places: typeof PLACES;
    packages: typeof PACKAGES;
    transactions: typeof TRANSACTIONS;
    setPhone: (phone: string) => void;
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
    advanceJob: (id: string, expected: Job["status"]) => void;
    passJob: (id: string) => void;
    cancelJob: (id: string) => void;
    statusLabels: typeof STATUS_LABEL;
    performance: typeof PERFORMANCE;
    online: boolean;
    setOnline: (value: boolean) => void;
    approval: "approved" | "pending_verification";
    setApproval: (value: "approved" | "pending_verification") => void;
    pendingJobs: Job[];
    history: typeof HISTORY;
    offered: ServiceType[];
    toggleOffered: (id: ServiceType) => void;
    rideCategories: string[];
    toggleRide: (id: string) => void;
    runnerCompleted: Job[];
    rateJob: (id: string, stars: number) => void;
  };

const StoreContext = createContext<Store | null>(null);

/** In memory only: everything resets when the app reloads. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const businessWorkspace = useBusinessWorkspace();
  const runnerSetup = useRunnerSetup();
  const bookingDetails = useBookingDetails();
  const [role, setRole] = useState<Role>("customer");
  const [online, setOnline] = useState(false);
  const [offered, setOffered] = useState<ServiceType[]>(["ride", "errand", "truck", "delivery"]);
  const [rideCategories, setRideCategories] = useState<string[]>(RIDES.map((r) => r.label));
  const [passed, setPassed] = useState<string[]>([]);
  const [approval, setApproval] = useState<"approved" | "pending_verification">("approved");
  const [users, setUsers] = useState(USERS);
  const [stops, setStops] = useState<Stops>({ pickup: PLACES[0], destination: null });
  const [ride, setRide] = useState<Ride>(RIDES[0]);
  const [errand, setErrand] = useState<Errand>(ERRANDS[0]);
  const [selectedService, selectService] = useState<ServiceType | null>(null);
  const [jobs, setJobs] = useState<Job[]>(SAMPLE_JOBS);

  const nextJob = useRef(SAMPLE_JOBS.length + 1);
  const bookJob = (draft: JobDraft) => {
    const id = "job-" + nextJob.current++;
    setJobs((list) => [
      {
        ...draft,
        createdAt: Date.now(),
        id,
        fareNad: draft.fareNad ?? SERVICES[draft.service].fareNad,
        status: "pending",
      },
      ...list,
    ]);
    return id;
  };

  const advanceJob = (id: string, expected: Job["status"]) =>
    setJobs((list) =>
      list.map((job) => {
        if (
          role !== "runner" ||
          approval !== "approved" ||
          job.id !== id ||
          job.status !== expected
        )
          return job;
        if (
          expected === "pending" &&
          (!online ||
            list.some(
              (j) =>
                j.runner === USERS.runner.email &&
                j.status !== "completed" &&
                j.status !== "cancelled",
            ))
        )
          return job;
        if (
          job.status === "in_progress" &&
          job.dropoffs &&
          (job.stopIndex ?? 0) + 1 < job.dropoffs.length
        )
          return { ...job, status: "en_route", stopIndex: (job.stopIndex ?? 0) + 1 };
        const next = NEXT_STATUS[job.status];
        return next
          ? {
              ...job,
              status: next,
              runner: USERS.runner.email,
              completedAt: next === "completed" ? Date.now() : undefined,
            }
          : job;
      }),
    );

  return (
    <StoreContext.Provider
      value={{
        ...businessWorkspace,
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
        nearbyRunners: NEARBY_RUNNERS,
        services: SERVICES,
        selectedService,
        selectService,
        role,
        user: users[role],
        packages: PACKAGES,
        transactions: TRANSACTIONS,
        setPhone: (phone) =>
          setUsers((previous) => ({ ...previous, [role]: { ...previous[role], phone } })),
        setRole,
        jobs,
        bookJob,
        advanceJob,
        passJob: (id) => setPassed((list) => [...list, id]),
        cancelJob: (id) =>
          setJobs((list) =>
            list.map((j) =>
              j.id === id && j.status === "pending" ? { ...j, status: "cancelled" } : j,
            ),
          ),
        statusLabels: STATUS_LABEL,
        performance: PERFORMANCE,
        online,
        history: HISTORY,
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
        toggleRide: (id) =>
          setRideCategories((list) =>
            list.includes(id)
              ? list.length === 1
                ? list
                : list.filter((x) => x !== id)
              : [...list, id],
          ),
        setOnline,
        approval,
        setApproval,
        pendingJobs: jobs.filter(
          (j) =>
            !passed.includes(j.id) &&
            offered.includes(j.service) &&
            (j.service !== "ride" || !j.variant || rideCategories.includes(j.variant)) &&
            j.status === "pending" &&
            (!j.scheduledAt || j.scheduledAt <= Date.now()),
        ),
        runnerCompleted: jobs.filter(
          (j) => j.runner === USERS.runner.email && j.status === "completed",
        ),
        rateJob: (id, stars) =>
          setJobs((list) =>
            list.map((j) =>
              j.id === id && j.status === "completed" ? { ...j, rating: stars } : j,
            ),
          ),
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

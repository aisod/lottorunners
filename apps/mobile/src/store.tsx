import { createContext, useContext, useState, type ReactNode } from "react";

import {
  NEXT_STATUS,
  SAMPLE_JOBS,
  SERVICES,
  USERS,
  type Job,
  type JobDraft,
  type Role,
  type User,
} from "./data";

type Store = {
  role: Role;
  user: User;
  setRole: (role: Role) => void;
  jobs: Job[];
  bookJob: (draft: JobDraft) => void;
  advanceJob: (id: string) => void;
};

const StoreContext = createContext<Store | null>(null);

/** In memory only: everything resets when the app reloads. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role>("customer");
  const [jobs, setJobs] = useState<Job[]>(SAMPLE_JOBS);

  const bookJob = (draft: JobDraft) =>
    setJobs((list) => [
      {
        ...draft,
        id: `job-${list.length + 1}`,
        fareNad: SERVICES[draft.service].fareNad,
        status: "pending",
      },
      ...list,
    ]);

  const advanceJob = (id: string) =>
    setJobs((list) =>
      list.map((job) => {
        const next = NEXT_STATUS[job.status];
        return job.id === id && next ? { ...job, status: next } : job;
      }),
    );

  return (
    <StoreContext.Provider value={{ role, user: USERS[role], setRole, jobs, bookJob, advanceJob }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside StoreProvider");
  return store;
}

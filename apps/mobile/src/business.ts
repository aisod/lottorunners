import { useStore } from "./store";
import type { Job, MapPoint } from "./data";

export function findBusinessDispatch(jobs: Job[], id: string, email: string) {
  return jobs.find((job) => job.id === id && !!job.batch && job.customer === email);
}
export function legDistance(a: MapPoint, b: MapPoint) {
  const rad = Math.PI / 180;
  return (
    12742 *
    Math.asin(
      Math.sqrt(
        Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
          Math.cos(a.lat * rad) *
            Math.cos(b.lat * rad) *
            Math.sin(((b.lng - a.lng) * rad) / 2) ** 2,
      ),
    )
  );
}
export const completedBusinessJobs = (jobs: Job[]) => jobs.filter((job) => job.status === "completed");

export function useBusinessReport() {
  const { jobs, user } = useStore();
  const dispatches = jobs.filter((j) => j.batch && j.customer === user.email);
  const now = new Date();
  const current = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const billable = completedBusinessJobs(dispatches);
  const mtd = billable.filter((j) => (j.createdAt ?? 0) >= current);
  const sum = (rows: typeof jobs) => rows.reduce((n, j) => n + j.fareNad, 0);
  const months = new Map<string, number>();
  for (const j of billable) {
    const d = new Date(j.createdAt ?? 0);
    const key = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0")].join("-");
    months.set(key, (months.get(key) ?? 0) + j.fareNad);
  }
  const totals = new Map<string, number>();
  for (const j of mtd) totals.set(j.service, (totals.get(j.service) ?? 0) + j.fareNad);
  const top = [...totals].sort((a, b) => b[1] - a[1])[0];
  return {
    dispatches,
    mtdSpend: sum(mtd),
    total: sum(billable),
    active: dispatches.filter((j) => j.status !== "completed" && j.status !== "cancelled"),
    flags: dispatches.filter((j) => j.fareNad >= 2500 && j.status !== "cancelled").length,
    months,
    top: top && sum(mtd) > 0 ? top[0] + " · " + Math.round((top[1] * 100) / sum(mtd)) + "%" : "—",
  };
}

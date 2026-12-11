import type { Job } from "./data";
export function netFare(job: Job) {
  return Math.round(job.fareNad * (1 - 0.3333) * 100) / 100;
}
export function earnings(jobs: Job[]) {
  const now = new Date();
  const today = new Date(now).setHours(0, 0, 0, 0);
  const week = new Date(today);
  week.setDate(week.getDate() - week.getDay());
  const month = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const since = (start: number) =>
    jobs.filter((j) => (j.completedAt ?? 0) >= start).reduce((sum, j) => sum + netFare(j), 0);
  return {
    today: since(today),
    week: since(week.getTime()),
    month: since(month),
    average: jobs.length ? since(month) / jobs.length : 0,
  };
}

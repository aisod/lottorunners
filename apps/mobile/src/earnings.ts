import type { Job } from "./data";
export function netFare(job: Job, feePercent: number) {
  return Math.round(job.fareNad * (1 - feePercent / 100) * 100) / 100;
}
export function earnings(jobs: Job[], feePercent: number) {
  const now = new Date();
  const today = new Date(now).setHours(0, 0, 0, 0);
  const week = new Date(today);
  week.setDate(week.getDate() - ((week.getDay() + 6) % 7));
  const month = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const since = (start: number) =>
    jobs
      .filter((j) => (j.completedAt ?? 0) >= start)
      .reduce((sum, j) => sum + netFare(j, feePercent), 0);
  return {
    today: since(today),
    week: since(week.getTime()),
    month: since(month),
    average: jobs.length
      ? jobs.reduce((sum, j) => sum + netFare(j, feePercent), 0) / jobs.length
      : 0,
  };
}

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
export function useBusinessReport() {
  const { jobs, user } = useStore();
  const dispatches = jobs.filter((j) => j.batch && j.customer === user.email);
  const now = new Date();
  const current = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const billable = dispatches.filter((j) => j.status !== "cancelled");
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

export function parseDispatchCsv(input: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false,
    closed = false;
  const csv = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  function finishCell() {
    row.push(cell.trim());
    cell = "";
    closed = false;
  }
  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (csv[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (char === ",") finishCell();
    else if (char === "\n") {
      finishCell();
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else if (char === '"' && !cell && !closed) quoted = true;
    else if (char === '"' || (closed && char.trim()))
      throw Error("Check quotation marks in the CSV.");
    else cell += char;
  }
  if (quoted) throw Error("Close the quoted field in the CSV.");
  finishCell();
  if (row.some(Boolean)) rows.push(row);
  const header = rows[0]?.map((c) => c.toLowerCase()) ?? [];
  const address = header.indexOf("address"),
    notes = address < 0 ? 1 : header.indexOf("notes");
  if (address >= 0) rows.shift();
  if (!rows.length || rows.length > 500) throw Error("Paste between 1 and 500 stops.");
  return rows.map((cells, index) => {
    const value = cells[Math.max(address, 0)];
    if (!value || value.length < 3)
      throw Error("Enter a full address for stop " + (index + 1) + ".");
    return { address: value, notes: cells[notes] ?? "" };
  });
}

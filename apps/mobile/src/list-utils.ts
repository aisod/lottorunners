export type Cursor = { updated_at: string; id: string };

export function pageCursor<T extends Cursor>(rows: readonly T[], pageSize = 20): Cursor | null {
  if (rows.length < pageSize) return null;
  const last = rows[rows.length - 1];
  return { updated_at: last.updated_at, id: last.id };
}

export function debounce(fn: () => void, delay: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    clearTimeout(timer);
    timer = setTimeout(fn, delay);
  };
  run.cancel = () => clearTimeout(timer);
  return run;
}

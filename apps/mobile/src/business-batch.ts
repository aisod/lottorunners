export const MAX_BATCH_STOPS = 500;

type InputStop = { address: string; notes: string; row?: number };
export type BatchRowError = { row: number; message: string };

export function createBusinessBatchKey() {
  return `batch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function formatBatchRowErrors(errors: BatchRowError[]) {
  return errors.map(({ row, message }) => `Row ${row}. ${message}`).join("\n");
}

export function parseBusinessStops<T extends InputStop>(input: T[]) {
  const stops: (T & { row: number })[] = [];
  const errors: BatchRowError[] = [];
  for (const [index, stop] of input.entries()) {
    const row = stop.row ?? index + 1;
    const address = stop.address.trim();
    if (index >= MAX_BATCH_STOPS) {
      errors.push({ row, message: `Use at most ${MAX_BATCH_STOPS} stops per batch.` });
      break;
    }
    if (address.length < 3) {
      errors.push({ row, message: "Enter a full address with at least 3 characters." });
    } else {
      stops.push({ ...stop, address, notes: stop.notes.trim(), row });
    }
  }
  if (!input.length) errors.push({ row: 1, message: "Add at least one dispatch stop." });
  return { stops, errors };
}

export function parseBusinessCsv(input: string) {
  const records: { cells: string[]; row: number }[] = [];
  const errors: BatchRowError[] = [];
  const csv = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let closed = false;
  let row = 1;
  let line = 1;
  function finishCell() {
    cells.push(cell.trim());
    cell = "";
    closed = false;
  }
  function finishRecord() {
    finishCell();
    if (cells.length > 1 || cells.some(Boolean)) records.push({ cells, row });
    cells = [];
  }
  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];
    if (quoted) {
      if (char !== '"') {
        cell += char;
        if (char === "\n") line++;
      } else if (csv[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (char === ",") {
      finishCell();
    } else if (char === "\n") {
      finishRecord();
      row = ++line;
    } else if (char === '"' && !cell.trim() && !closed) {
      cell = "";
      quoted = true;
    } else if (char === '"' || (closed && char.trim())) {
      errors.push({ row, message: "Check quotation marks in the CSV." });
      return { stops: [], errors };
    } else {
      cell += char;
    }
  }
  if (quoted)
    return { stops: [], errors: [{ row, message: "Close the quoted field in the CSV." }] };
  finishRecord();
  const header = records[0]?.cells.map((column) => column.toLowerCase()) ?? [];
  const addressColumn = header.indexOf("address");
  const notesColumn = addressColumn < 0 ? 1 : header.indexOf("notes");
  const rows = addressColumn < 0 ? records : records.slice(1);
  return parseBusinessStops(
    rows.map(({ cells, row }) => ({
      row,
      address: cells[Math.max(0, addressColumn)] ?? "",
      notes: cells[notesColumn] ?? "",
    })),
  );
}

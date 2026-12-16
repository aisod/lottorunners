export type BillingSnapshot = {
  id: string;
  kind: "receipt" | "invoice";
  reference: string;
  issued_at: string;
  issuer: string;
  issuer_address?: string;
  issuer_contact?: string;
  currency?: string;
  total_cents?: number | string;
  lines: { label: string; amountCents: number; date: string }[];
};

const pageTop = 682;
const pageBottom = 110;
const lineHeight = 12;
const rowPadding = 6;
const descriptionX = 123;
const descriptionWidth = 335;
const descriptionSize = 10;

// Helvetica glyph widths in 1/1000 em for printable ASCII (standard AFM values).
const helveticaWidths: Record<string, number> = {
  " ": 278,
  "!": 278,
  '"': 355,
  "#": 556,
  $: 556,
  "%": 889,
  "&": 667,
  "'": 191,
  "(": 333,
  ")": 333,
  "*": 389,
  "+": 584,
  ",": 278,
  "-": 333,
  ".": 278,
  "/": 278,
  ":": 278,
  ";": 278,
  "<": 584,
  "=": 584,
  ">": 584,
  "?": 556,
  "@": 1015,
  A: 667,
  B: 667,
  C: 722,
  D: 722,
  E: 667,
  F: 611,
  G: 778,
  H: 722,
  I: 278,
  J: 500,
  K: 667,
  L: 556,
  M: 833,
  N: 722,
  O: 778,
  P: 667,
  Q: 778,
  R: 722,
  S: 667,
  T: 611,
  U: 722,
  V: 667,
  W: 944,
  X: 667,
  Y: 667,
  Z: 611,
  "[": 278,
  "\\": 278,
  "]": 278,
  "^": 469,
  _: 556,
  "`": 333,
  a: 556,
  b: 556,
  c: 500,
  d: 556,
  e: 556,
  f: 278,
  g: 556,
  h: 556,
  i: 222,
  j: 222,
  k: 500,
  l: 222,
  m: 833,
  n: 556,
  o: 556,
  p: 556,
  q: 556,
  r: 333,
  s: 500,
  t: 278,
  u: 556,
  v: 500,
  w: 722,
  x: 500,
  y: 500,
  z: 500,
  "{": 334,
  "|": 260,
  "}": 334,
  "~": 584,
};
for (let digit = 0; digit <= 9; digit += 1) helveticaWidths[String(digit)] = 556;

// Characters outside Latin-1 that WinAnsi (the PDF font encoding used here) can still draw.
const winAnsiExtras: Record<string, number> = {
  "€": 0x80,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "•": 0x95,
  "–": 0x96,
  "—": 0x97,
};

/**
 * Maps text to single-byte WinAnsi characters. Latin letters with accents survive. Scripts that
 * Helvetica cannot draw (Cyrillic, Arabic, CJK ...) become "?"; they need an embedded font.
 */
export function toWinAnsi(value: string) {
  let out = "";
  for (const char of value.normalize("NFC")) {
    const code = char.codePointAt(0)!;
    if (code === 0x09 || code === 0x0a || code === 0x0d) out += " ";
    else if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) out += char;
    else if (winAnsiExtras[char] !== undefined) out += String.fromCharCode(winAnsiExtras[char]);
    else out += "?";
  }
  return out;
}

export function textWidth(text: string, size: number) {
  let units = 0;
  for (const char of text) units += helveticaWidths[char] ?? 1000;
  return (units * size) / 1000;
}

/** Breaks text into lines no wider than `maxWidth`, splitting a single over-long word if needed. */
export function wrapText(text: string, size: number, maxWidth: number) {
  const lines: string[] = [];
  let current = "";
  const push = (word: string) => {
    const candidate = current ? current + " " + word : word;
    if (textWidth(candidate, size) <= maxWidth) {
      current = candidate;
      return;
    }
    if (current) lines.push(current);
    current = "";
    if (textWidth(word, size) <= maxWidth) {
      current = word;
      return;
    }
    let piece = "";
    for (const char of word) {
      if (textWidth(piece + char, size) > maxWidth && piece) {
        lines.push(piece);
        piece = "";
      }
      piece += char;
    }
    current = piece;
  };
  for (const word of text.split(/\s+/).filter(Boolean)) push(word);
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function pdfString(value: string) {
  return "(" + toWinAnsi(value).replace(/[()\\]/g, "\\$&") + ")";
}

function nad(cents: number) {
  return "N$ " + (cents / 100).toFixed(2);
}

function windhoekDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Windhoek",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (name: string) => parts.find((item) => item.type === name)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

type Row = { date: string; lines: string[]; amount: string };

function layoutPages(snapshot: BillingSnapshot, firstRowY: number) {
  const pages: Row[][] = [[]];
  let y = firstRowY;
  for (const row of snapshot.lines) {
    const lines = wrapText(row.label, descriptionSize, descriptionWidth);
    const height = lines.length * lineHeight + rowPadding;
    if (y - height < pageBottom && pages[pages.length - 1].length > 0) {
      pages.push([]);
      y = firstRowY;
    }
    pages[pages.length - 1].push({
      date: windhoekDate(row.date),
      lines,
      amount: nad(row.amountCents),
    });
    y -= height;
  }
  return pages;
}

export function renderBillingPdf(snapshot: BillingSnapshot) {
  const objects: string[] = [];
  if (snapshot.currency && snapshot.currency !== "NAD")
    throw new Error("Unsupported billing currency.");
  if (snapshot.lines.some((row) => !Number.isSafeInteger(row.amountCents))) {
    throw new Error("Billing total is not safely representable.");
  }
  const total = snapshot.lines.reduce((sum, row) => sum + row.amountCents, 0);
  if (!Number.isSafeInteger(total)) throw new Error("Billing total is not safely representable.");
  if (snapshot.total_cents !== undefined) {
    const storedTotal = Number(snapshot.total_cents);
    if (!Number.isSafeInteger(storedTotal) || storedTotal !== total) {
      throw new Error("Billing total does not match its stored snapshot.");
    }
  }
  const issuerLines = [snapshot.issuer_address, snapshot.issuer_contact]
    .filter((value): value is string => Boolean(value?.trim()))
    .flatMap((value) => wrapText(value, 9, 511));
  const title = snapshot.issuer + " " + (snapshot.kind === "invoice" ? "statement" : "receipt");
  const titleSize = Math.max(10, Math.min(20, (511 / Math.max(textWidth(title, 20), 1)) * 20));
  const titleLines = wrapText(title, Math.floor(titleSize), 511);
  const headerShift = (titleLines.length - 1 + issuerLines.length) * lineHeight;
  const firstRowY = pageTop - headerShift;
  const layout = layoutPages(snapshot, firstRowY);
  const pages = layout.length;
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push(
    "<< /Type /Pages /Count " +
      pages +
      " /Kids [" +
      Array.from({ length: pages }, (_, index) => 4 + index * 2 + " 0 R").join(" ") +
      "] >>",
  );
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  for (let index = 0; index < pages; index += 1) {
    const pageId = 4 + index * 2;
    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] " +
        "/Resources << /Font << /F1 3 0 R >> >> /Contents " +
        (pageId + 1) +
        " 0 R >>",
    );
    const commands: string[] = [];
    function line(text: string, x: number, y: number, size = 10) {
      commands.push("BT /F1 " + size + " Tf " + x + " " + y + " Td " + pdfString(text) + " Tj ET");
    }

    // Shrink the title so a long issuer name stays on the page instead of being cut off.
    titleLines.forEach((value, offset) =>
      line(value, 42, 790 - offset * lineHeight, Math.floor(titleSize)),
    );
    const titleShift = (titleLines.length - 1) * lineHeight;
    line("Document " + snapshot.id, 42, 765 - titleShift);
    line("Reference " + snapshot.reference, 42, 749 - titleShift);
    line("Issued " + windhoekDate(snapshot.issued_at), 42, 733 - titleShift);
    issuerLines.forEach((value, offset) =>
      line(value, 42, 717 - titleShift - offset * lineHeight, 9),
    );
    const headerY = 701 - headerShift;
    line("Date", 42, headerY);
    line("Description", descriptionX, headerY);
    line("Amount", 470, headerY);
    let y = firstRowY;
    for (const row of layout[index]) {
      line(row.date, 42, y);
      for (const [offset, text] of row.lines.entries()) {
        line(text, descriptionX, y - offset * lineHeight);
      }
      line(row.amount, 470, y);
      y -= row.lines.length * lineHeight + rowPadding;
    }
    if (index === pages - 1) line("Total " + nad(total), 415, 77, 13);
    line("Page " + (index + 1) + " of " + pages, 42, 49);
    const content = commands.join("\n") + "\n";
    objects.push("<< /Length " + content.length + " >>\nstream\n" + content + "endstream");
  }

  // Every character is a single byte (ASCII or WinAnsi), so string offsets equal byte offsets.
  let pdf = "%PDF-1.4\n";
  const offsets = ["0000000000 65535 f \n"];
  for (const [index, object] of objects.entries()) {
    offsets.push(String(pdf.length).padStart(10, "0") + " 00000 n \n");
    pdf += index + 1 + " 0 obj\n" + object + "\nendobj\n";
  }
  const xref = pdf.length;
  pdf +=
    "xref\n0 " +
    offsets.length +
    "\n" +
    offsets.join("") +
    "trailer\n<< /Size " +
    offsets.length +
    " /Root 1 0 R >>\nstartxref\n" +
    xref +
    "\n%%EOF\n";
  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i += 1) bytes[i] = pdf.charCodeAt(i) & 0xff;
  return bytes;
}

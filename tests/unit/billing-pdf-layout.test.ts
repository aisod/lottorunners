import { describe, expect, it } from "vitest";
import {
  renderBillingPdf,
  textWidth,
  toWinAnsi,
  wrapText,
  type BillingSnapshot,
} from "../../src/lib/billing-pdf";

const snapshot = (labels: string[], issuer = "Lotto Runners"): BillingSnapshot => ({
  id: "doc-1",
  kind: "invoice",
  reference: "2026-12",
  issuer,
  issued_at: "2026-12-31T08:00:00Z",
  lines: labels.map((label) => ({
    label,
    amountCents: 2500,
    date: "2026-12-10T08:00:00Z",
  })),
});

const latin1 = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

describe("billing PDF text and layout", () => {
  it("keeps accented Latin letters as real WinAnsi bytes instead of question marks", () => {
    const bytes = renderBillingPdf(snapshot(["Pickup for José Müller, Straße"]));
    const text = latin1(bytes);
    expect(text).toContain("/Encoding /WinAnsiEncoding");
    expect(text).toContain("José Müller, Straße");
    expect([...bytes]).toContain(0xe9); // é
    expect([...bytes]).toContain(0xfc); // ü
    expect([...bytes]).toContain(0xdf); // ß
  });

  it("maps the euro sign and typographic punctuation to their WinAnsi codes", () => {
    expect(toWinAnsi("€5 “quoted” – dash")).toBe("\x805 \x93quoted\x94 \x96 dash");
    const bytes = renderBillingPdf({
      ...snapshot(["€5 “quoted” – dash"]),
      issuer_address: "€ Avenue",
    });
    expect([...bytes].filter((byte) => byte === 0x80)).toHaveLength(2);
    expect([...bytes]).toContain(0x93);
    expect([...bytes]).toContain(0x96);
  });

  it("replaces scripts Helvetica cannot draw with a question mark (needs an embedded font)", () => {
    expect(toWinAnsi("Иван 王")).toBe("???? ?");
  });

  it("wraps a long description onto several lines and loses none of the words", () => {
    const label =
      "Collect the signed registration documents from the Ministry of Works counter, " +
      "wait for stamping, then deliver both copies to the customer's office in Klein Windhoek";
    const pdf = latin1(renderBillingPdf(snapshot([label])));
    const drawn = [...pdf.matchAll(/ Td \((.*?)\) Tj ET/g)].map((m) => m[1]);
    const description = drawn.filter((s) => /Ministry|stamping|Klein|Collect|customer/.test(s));
    expect(description.length).toBeGreaterThan(1);
    const joined = description.join(" ").replace(/\\([()\\])/g, "$1");
    for (const word of label.split(" ")) expect(joined).toContain(word.replace(/[()]/g, ""));
    expect(joined).toContain("Klein Windhoek");
  });

  it("never lets a wrapped line exceed the column width and splits an unbroken word", () => {
    const lines = wrapText("short " + "x".repeat(120) + " tail", 10, 200);
    expect(lines.length).toBeGreaterThan(2);
    for (const line of lines) expect(textWidth(line, 10)).toBeLessThanOrEqual(200);
    expect(lines.join("").replace(/\s/g, "")).toBe("short" + "x".repeat(120) + "tail");
  });

  it("uses a conservative width for wide non-ASCII glyphs", () => {
    expect(textWidth("Æ", 10)).toBeGreaterThanOrEqual(8.89);
  });

  it("starts a new page when wrapped rows no longer fit, and keeps every offset valid", () => {
    const long = "An unusually long description that needs two or three lines on the page ".repeat(
      3,
    );
    const pdf = latin1(renderBillingPdf(snapshot(Array.from({ length: 30 }, () => long))));
    const count = Number(pdf.match(/\/Type \/Pages \/Count (\d+)/)?.[1]);
    expect(count).toBeGreaterThan(1);
    expect(pdf).toContain("Total N$ 750.00");
    expect(pdf).toContain("Page " + count + " of " + count);
    const offset = Number(pdf.match(/startxref\n(\d+)/)?.[1]);
    expect(pdf.slice(offset, offset + 4)).toBe("xref");
    const entries = pdf.slice(offset).match(/^\d{10} 00000 n /gm) ?? [];
    expect(entries).toHaveLength(3 + count * 2);
    entries.forEach((entry, i) => {
      expect(pdf.slice(Number(entry.slice(0, 10)))).toMatch(new RegExp("^" + (i + 1) + " 0 obj"));
    });
  });

  it("keeps byte offsets valid when the document contains non-ASCII bytes", () => {
    const bytes = renderBillingPdf(snapshot(["Zoë's café – €12", "Ünïcode"], "Müller & Söhne"));
    const pdf = latin1(bytes);
    expect(pdf.length).toBe(bytes.length);
    const offset = Number(pdf.match(/startxref\n(\d+)/)?.[1]);
    expect(pdf.slice(offset, offset + 4)).toBe("xref");
  });

  it("shrinks a very long issuer name instead of running off the page", () => {
    const pdf = latin1(
      renderBillingPdf(snapshot(["x"], "The Very Long Registered Company Name ".repeat(3))),
    );
    const size = Number(pdf.match(/BT \/F1 (\d+) Tf 42 790 Td/)?.[1]);
    expect(size).toBeLessThan(20);
    expect(size).toBeGreaterThanOrEqual(10);
  });

  it("wraps the maximum issuer name when shrinking alone cannot fit", () => {
    const pdf = latin1(renderBillingPdf(snapshot(["x"], "W".repeat(160))));
    const lines = [...pdf.matchAll(/BT \/F1 (\d+) Tf 42 (\d+) Td \((W+)\) Tj ET/g)];
    expect(lines.length).toBeGreaterThan(1);
    for (const [, size, , value] of lines)
      expect(textWidth(value, Number(size))).toBeLessThanOrEqual(511);
  });

  it("prints document and payment dates in Windhoek time", () => {
    const doc = snapshot(["overnight"]);
    doc.issued_at = "2026-12-10T22:30:00Z";
    doc.lines[0].date = "2026-12-10T22:30:00Z";
    const pdf = latin1(renderBillingPdf(doc));
    expect(pdf).toContain("Issued 2026-12-11");
    expect(pdf).toContain("(2026-12-11)");
  });

  it("refuses to render inconsistent or unsafe financial totals", () => {
    const doc = { ...snapshot(["item"]), currency: "NAD", total_cents: 2501 };
    expect(() => renderBillingPdf(doc)).toThrow(/total/i);
    expect(() => renderBillingPdf({ ...doc, total_cents: "9007199254740993" })).toThrow(/total/i);
    expect(() => renderBillingPdf({ ...doc, total_cents: 2500, currency: "USD" })).toThrow(
      /currency/i,
    );
  });
});

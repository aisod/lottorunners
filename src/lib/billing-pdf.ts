export type BillingSnapshot = {
  id: string;
  kind: "receipt" | "invoice";
  reference: string;
  issued_at: string;
  issuer: string;
  lines: { label: string; amountCents: number; date: string }[];
};

const linesPerPage = 32;

function pdfString(value: string) {
  return (
    "(" +
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\x20-\x7e]/g, "?")
      .replace(/[()\\]/g, "\\$&") +
    ")"
  );
}

function nad(cents: number) {
  return "N$ " + (cents / 100).toFixed(2);
}

export function renderBillingPdf(snapshot: BillingSnapshot) {
  const objects: string[] = [];
  const total = snapshot.lines.reduce((sum, row) => sum + row.amountCents, 0);
  const pages = Math.max(1, Math.ceil(snapshot.lines.length / linesPerPage));
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push(
    "<< /Type /Pages /Count " +
      pages +
      " /Kids [" +
      Array.from({ length: pages }, (_, index) => 4 + index * 2 + " 0 R").join(" ") +
      "] >>",
  );
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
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

    line(snapshot.issuer + " " + snapshot.kind, 42, 790, 20);
    line("Document " + snapshot.id, 42, 765);
    line("Reference " + snapshot.reference, 42, 749);
    line("Issued " + snapshot.issued_at.slice(0, 10), 42, 733);
    line("Date", 42, 701);
    line("Description", 123, 701);
    line("Amount", 470, 701);
    const start = index * linesPerPage;
    for (const [offset, row] of snapshot.lines.slice(start, start + linesPerPage).entries()) {
      const y = 682 - offset * 18;
      line(row.date.slice(0, 10), 42, y);
      line(row.label.slice(0, 58), 123, y);
      line(nad(row.amountCents), 470, y);
    }
    if (index === pages - 1) line("Total " + nad(total), 415, 77, 13);
    line("Page " + (index + 1) + " of " + pages, 42, 49);
    const content = commands.join("\n") + "\n";
    objects.push("<< /Length " + content.length + " >>\nstream\n" + content + "endstream");
  }

  // All interpolated PDF content has been encoded as ASCII, so byte offsets equal string offsets.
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
  return new TextEncoder().encode(pdf);
}

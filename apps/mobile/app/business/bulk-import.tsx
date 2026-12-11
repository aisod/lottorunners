import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field, ErrorText } from "../../src/ui/Forms";
import { Button, Title, Body } from "../../src/ui";

export default function BulkImport() {
  const s = useStore();
  const [csv, setCsv] = useState("");
  const [error, setError] = useState("");
  function parse() {
    if (!csv.trim()) return setError("Choose a CSV file with an address column before continuing.");
    const rows = csv.trim().split(/\r?\n/).filter(Boolean);
    if (rows[0]?.toLowerCase().includes("address")) rows.shift();
    const stops = rows
      .map((line) => {
        const cells = Array.from((line + ",").matchAll(/("(?:[^"]|"")*"|[^,]*),/g), (match) =>
          match[1].trim().replace(/^"|"$/g, "").replace(/""/g, '"'),
        );
        return { address: cells[0] ?? "", notes: cells[1] ?? "" };
      })
      .filter((r) => r.address.length >= 3)
      .slice(0, 500);
    if (!stops.length)
      return setError("No valid addresses found. Use columns: address, notes (optional).");
    s.updateBatch({
      name: "Imported batch",
      pickup: "",
      service: "delivery",
      stops,
      imported: true,
    });
    router.push("/business/bulk-review");
  }
  return (
    <Page title="Bulk import">
      <Title>Spreadsheet upload</Title>
      <Body>Expected columns: address, notes (optional). CSV · max 500 rows</Body>
      <Choice
        label="Choose mock CSV"
        detail="File upload placeholder"
        onPress={() =>
          setCsv(
            'address,notes\n"' +
              s.places[1].label +
              '",Reception desk\n"' +
              s.places[2].label +
              '",Front entrance',
          )
        }
      />
      <Field label="CSV preview" multiline value={csv} onChangeText={setCsv} />
      <ErrorText message={error} />
      <Button label="Parse & review" onPress={parse} />
      <Choice
        label="Back to manual entry"
        onPress={() => router.replace("/business/bulk-request")}
      />
    </Page>
  );
}

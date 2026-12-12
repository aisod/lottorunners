import { parseDispatchCsv } from "../../src/business";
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
    try {
      const stops = parseDispatchCsv(csv);
      s.updateBatch({ name: s.batch.name.trim() || "Imported batch", stops, imported: true });
    } catch (cause) {
      return setError(cause instanceof Error ? cause.message : "Could not read CSV.");
    }
    router.push("/business/bulk-review");
  }
  return (
    <Page step="Bulk dispatch · 2 of 3" title="Bulk import">
      <Title>Paste dispatch stops</Title>
      <Body>Expected columns: address, notes (optional). CSV · max 500 rows</Body>
      <Field
        label="CSV text"
        autoCapitalize="none"
        autoCorrect={false}
        multiline
        value={csv}
        onChangeText={setCsv}
      />
      <ErrorText message={error} />
      <Button label="Parse & review" onPress={parse} />
      <Choice
        label="Back to manual entry"
        onPress={() => router.replace("/business/bulk-request")}
      />
    </Page>
  );
}

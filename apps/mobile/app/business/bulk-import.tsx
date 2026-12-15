import { parseDispatchCsv } from "../../src/business";
import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field, ErrorText } from "../../src/ui/Forms";
import { Button, Title, Body } from "../../src/ui";
import { canPickOnMap } from "../../src/components/Map";
import { resolveDispatchAddresses } from "../../src/dispatch-addresses";

export default function BulkImport() {
  const s = useStore();
  const [csv, setCsv] = useState("");
  const [error, setError] = useState("");
  function parse() {
    try {
      const stops = parseDispatchCsv(csv);
      const name = s.batch.name.trim() || "Imported batch";
      s.updateBatch({ name, stops, imported: true });
      const addresses = resolveDispatchAddresses({ ...s.batch, stops }, s.places, canPickOnMap);
      if ("error" in addresses) {
        setError(addresses.error + " Open Edit dispatch details to finish your draft.");
        return;
      }
    } catch (cause) {
      return setError(cause instanceof Error ? cause.message : "Could not read CSV.");
    }
    router.push("/business/bulk-review");
  }
  return (
    <Page step="Bulk dispatch" title="Bulk import">
      <Title>Paste dispatch stops</Title>
      <Body>Expected columns: address, notes (optional). CSV · max 500 rows</Body>
      <Field
        label="CSV text"
        autoCapitalize="none"
        autoCorrect={false}
        multiline
        value={csv}
        onChangeText={(text) => {
          setCsv(text);
          setError("");
        }}
      />
      <ErrorText message={error} />
      <Button label="Parse & review" onPress={parse} />
      <Choice
        label="Edit dispatch details"
        onPress={() => router.dismissTo("/business/bulk-request")}
      />
    </Page>
  );
}

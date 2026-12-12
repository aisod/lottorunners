import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { PayoutAccount } from "../../src/components/PayoutAccount";
import { Page, ErrorText } from "../../src/ui/Forms";
import { Button, Body } from "../../src/ui";
export default function Banking() {
  const s = useStore(),
    [suffix, setSuffix] = useState(s.bankSuffix),
    [error, setError] = useState("");
  return (
    <Page title="Payout details">
      <Body>Weekly payout schedule · Fridays</Body>
      <PayoutAccount suffix={suffix} onChange={setSuffix} />
      <ErrorText message={error} />
      <Button
        label="Save payout details"
        onPress={() => {
          if (!/^\d{4}$/.test(suffix)) return setError("Enter the last four digits.");
          s.setBankSuffix(suffix);
          s.setBankPreview(true);
          router.replace("/runner/settings");
        }}
      />
    </Page>
  );
}

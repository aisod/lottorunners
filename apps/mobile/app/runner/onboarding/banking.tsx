import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../../src/store";
import { PayoutAccount } from "../../../src/components/PayoutAccount";
import { Page, ErrorText, useAction } from "../../../src/ui/Forms";
import { Button, Body } from "../../../src/ui";
export default function Banking() {
  const s = useStore(),
    [suffix, setSuffix] = useState(s.bankSuffix);
  const { run, busy, error } = useAction(async () => {
    if (!/^\d{4}$/.test(suffix)) throw Error("Enter the last four digits.");
    await s.saveRunnerMetadata({ mobile_bank_suffix: suffix });
    s.setBankSuffix(suffix);
    s.setBankPreview(true);
    router.push("/runner/onboarding/training");
  }, "Could not save the payout reference.");
  return (
    <Page step="Runner setup · 4 of 6" title="Payout account details">
      <PayoutAccount suffix={suffix} onChange={setSuffix} />
      <ErrorText message={error} />
      <Button label="Continue to training" disabled={busy} onPress={run} />
    </Page>
  );
}

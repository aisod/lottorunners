import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../../src/store";
import { Page, Choice, ErrorText } from "../../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../../src/ui";

export default function Banking() {
  const s = useStore();
  const [error, setError] = useState("");
  return (
    <Page title="Runner setup">
      <Title>Payout account details</Title>
      <Body>Weekly payout schedule · Fridays</Body>
      <Card>
        <Body>Bank name · Mock bank</Body>
        <Body>Branch code · Hidden</Body>
        <Body>Account holder · Test Runner</Body>
        <Body>Account number · •••• 1234</Body>
      </Card>
      <Choice
        label="Use masked mock account"
        selected={s.bankPreview}
        detail="Banking placeholder"
        onPress={() => s.setBankPreview(true)}
      />
      <Title>Payout security</Title>
      <Body>Bank statement or confirmation letter may be required for payout verification.</Body>
      <ErrorText message={error} />
      <Button
        label="Continue to training"
        onPress={() =>
          s.bankPreview
            ? router.push("/runner/onboarding/training")
            : setError("Select the mock payout account.")
        }
      />
    </Page>
  );
}

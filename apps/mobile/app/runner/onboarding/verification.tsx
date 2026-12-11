import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../../src/store";
import { Page, Choice, ErrorText } from "../../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../../src/ui";

export default function Verification() {
  const s = useStore();
  const [error, setError] = useState("");
  return (
    <Page title="Runner setup">
      <Title>Your onboarding progress</Title>
      <Card>
        <Body>Account created · Done</Body>
        <Body>Services selected · Done</Body>
        <Body>Documents uploaded · {s.documents.length}/4 mock documents</Body>
        <Body>
          Payout and training complete ·{" "}
          {s.bankPreview && s.standards && s.consent ? "Yes" : "Pending"}
        </Body>
        <Body>{s.approval === "pending_verification" ? "Under review" : "Active mock runner"}</Body>
      </Card>
      <Choice label="Contact runner support" onPress={() => router.push("/runner/support-help")} />
      <ErrorText message={error} />
      {s.approval !== "pending_verification" && (
        <Button
          label="Submit for review"
          onPress={() => {
            if (
              s.documents.length !== 4 ||
              !s.vehicle.model ||
              !s.bankPreview ||
              !s.standards ||
              !s.consent
            )
              return setError("Complete the onboarding steps before submitting.");
            s.setApproval("pending_verification");
            s.setOnline(false);
          }}
        />
      )}
      <Button label="Back to dashboard" onPress={() => router.replace("/runner/dashboard")} />
    </Page>
  );
}

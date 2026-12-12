import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../../src/store";
import { Page, Choice, ErrorText } from "../../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../../src/ui";

export default function Verification() {
  const s = useStore();
  const [error, setError] = useState("");
  return (
    <Page step="Runner setup · 6 of 6" title="Runner setup">
      <Title>Your onboarding progress</Title>
      <Card>
        <Body>Account created · Done</Body>
        <Body>Services selected · {s.offered.map((id) => s.services[id].label).join(", ")}</Body>
        <Body>Vehicle details · {s.vehicle.model || "Pending"}</Body>
        <Body>
          {s.account.configured
            ? "Document uploads unavailable"
            : "Demo documents selected · " + s.documents.length + "/4"}
        </Body>
        <Body>
          Payout and training complete ·{" "}
          {s.bankPreview && s.standards && s.consent ? "Yes" : "Pending"}
        </Body>
        <Body>
          {s.approval === "pending_verification"
            ? "Under review"
            : s.approval === "approved"
              ? "Approved"
              : "Setup in progress"}
        </Body>
      </Card>
      <Choice label="Contact runner support" onPress={() => router.push("/runner/support-help")} />
      <ErrorText message={error} />
      {s.approval !== "pending_verification" && (
        <Button
          disabled={s.account.configured}
          label={
            s.account.configured ? "Document uploads required before review" : "Submit for review"
          }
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

import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../../src/store";
import { Page, Choice, ErrorText } from "../../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../../src/ui";

export default function Training() {
  const s = useStore();
  const [error, setError] = useState("");
  return (
    <Page step="Runner setup · 5 of 6" title="Runner setup">
      <Title>Training &amp; activation checklist</Title>
      <Title>Service standards</Title>
      <Card>
        <Body>
          Arrival etiquette · Send a quick arrival message and confirm handover details before
          collecting items.
        </Body>
        <Body>
          Proof of completion · Capture clear proof photos or receipts whenever the task requires a
          documented handover.
        </Body>
        <Body>
          Customer safety · Follow secure delivery rules, never share customer data, and escalate
          any dispute to support.
        </Body>
      </Card>
      <Title>Verification acknowledgements</Title>
      <Choice
        label="I understand the Lotto Runners service standards and will follow the required conduct on every trip."
        selected={s.standards}
        onPress={() => s.setStandards(!s.standards)}
      />
      <Choice
        label="I consent to identity and background verification before I start accepting runner jobs."
        selected={s.consent}
        onPress={() => s.setConsent(!s.consent)}
      />
      <ErrorText message={error} />
      <Button
        label="Submit for verification"
        onPress={() =>
          s.standards && s.consent
            ? router.push("/runner/onboarding/verification")
            : setError("Accept both acknowledgements to continue.")
        }
      />
    </Page>
  );
}

import { LoadState } from "../../../src/ui/LoadState";
import { router } from "expo-router";
import { useStore } from "../../../src/store";
import { Page, Choice, ErrorText, useAction } from "../../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../../src/ui";

export default function Verification() {
  const s = useStore();
  const { run, busy, error } = useAction(s.submitRunnerSetup, "Could not submit for review.");
  const refresh = useAction(s.refreshRunnerStatus, "Could not refresh review status.");
  return (
    <Page step="Runner setup · 6 of 6" title="Runner setup">
      <Title>Your onboarding progress</Title>
      <Card>
        <Body>Account created · Done</Body>
        <Body>Services selected · {s.offered.map((id) => s.services[id].label).join(", ")}</Body>
        <Body>Vehicle details · {s.vehicle.model || "Pending"}</Body>
        <LoadState state={s.evidence}>
          <Body>Private photos on file · {s.evidence.paths.length}</Body>
        </LoadState>
        <Body>
          Payout and training complete ·{" "}
          {s.bankPreview && s.standards && s.consent ? "Yes" : "Pending"}
        </Body>
        <Body>
          {s.approval === "pending_verification"
            ? "Under review"
            : s.approval === "approved"
              ? "Approved"
              : s.approval === "suspended"
                ? "Account suspended"
                : s.approval === "rejected"
                  ? "Review declined. Update your application to reapply."
                  : "Setup in progress"}
        </Body>
      </Card>
      {(s.approval === "in_progress" || s.approval === "rejected") && (
        <Button
          label="Continue runner setup"
          onPress={() => router.push({ pathname: "/runner/settings", params: { setup: "1" } })}
        />
      )}
      {!!s.account.profile && (
        <Button
          variant="secondary"
          label="Refresh review status"
          disabled={busy || refresh.busy}
          onPress={refresh.run}
        />
      )}
      <ErrorText message={refresh.error} />
      <Choice label="Runner help" onPress={() => router.push("/runner/support-help")} />
      <ErrorText message={error} />
      {(s.approval === "in_progress" || s.approval === "rejected") && !!s.account.profile && (
        <Button label="Submit for review" disabled={busy} onPress={run} />
      )}
      <Button label="Back to dashboard" onPress={() => router.replace("/runner/dashboard")} />
    </Page>
  );
}

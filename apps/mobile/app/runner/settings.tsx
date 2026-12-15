import { router, useLocalSearchParams } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, ErrorText, useAction } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { AccountActions } from "../../src/components/AccountActions";

export default function Settings() {
  const s = useStore();
  const { setup } = useLocalSearchParams<{ setup?: string }>();
  const onboarding = setup === "1";
  const service = useAction(s.toggleOffered, "Could not save offered services.");
  const ride = useAction(s.toggleRide, "Could not save ride categories.");
  const saving = service.busy || ride.busy;
  return (
    <Page
      title={onboarding ? "Select your services" : "Runner settings"}
      step={onboarding ? "Runner setup · 1 of 6" : undefined}
    >
      <Card>
        <Body>Runner profile</Body>
        <Title>{s.user.name}</Title>
        <Body>
          {s.approval === "approved" ? "Verified runner account" : "Verification in progress"}
        </Body>
        <Body>Services active · {s.offered.length}</Body>
      </Card>
      {!onboarding && (
        <Choice label="Notifications" onPress={() => router.push("/notifications")} />
      )}
      <Title>Services you offer</Title>
      <Body>Choose at least one service for this shift.</Body>
      {(["ride", "delivery", "errand", "truck"] as const).map((id) => (
        <Choice
          key={id}
          label={id === "ride" ? "Taxi" : s.services[id].label}
          selected={s.offered.includes(id)}
          disabled={saving || (s.offered.length === 1 && s.offered.includes(id))}
          onPress={() => service.run(id)}
        />
      ))}
      {s.offered.includes("ride") && (
        <Card>
          <Title>Ride categories you accept</Title>
          {s.rides.map((r) => (
            <Choice
              key={r.id}
              label={r.label}
              selected={s.rideCategories.includes(r.label)}
              disabled={
                saving || (s.rideCategories.length === 1 && s.rideCategories.includes(r.label))
              }
              onPress={() => ride.run(r.label)}
            />
          ))}
          <Body>At least one ride category must stay selected.</Body>
        </Card>
      )}
      <ErrorText message={service.error || ride.error} />
      {onboarding ? (
        <Button
          disabled={saving}
          label="Continue to documents"
          onPress={() => router.push("/runner/onboarding/documents")}
        />
      ) : (
        <>
          <Title>Verification &amp; documents</Title>
          {["vehicle", "documents", "verification"].map((k) => (
            <Choice
              key={k}
              label={k[0].toUpperCase() + k.slice(1)}
              onPress={() => router.push(`/runner/onboarding/${k}`)}
            />
          ))}
          <Title>Payout account</Title>
          <Body>{s.bankSuffix ? "•••• " + s.bankSuffix : "No payout account selected"}</Body>
          <Choice
            label="Update payout details"
            onPress={() => router.push("/runner/payout-details")}
          />
          <Title>Management</Title>
          {[
            ["Runner Performance", "performance"],
            ["Runner Earnings", "earnings"],
            ["Activity History", "activity-history"],
            ["Support & Help", "support-help"],
          ].map(([label, path]) => (
            <Choice key={path} label={label} onPress={() => router.push(`/runner/${path}`)} />
          ))}
          <AccountActions />
        </>
      )}
    </Page>
  );
}

import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice } from "../../src/ui/Forms";
import { Title, Body, Card } from "../../src/ui";
import { AccountActions } from "../../src/components/AccountActions";

export default function Settings() {
  const s = useStore();
  return (
    <Page title="Runner settings">
      <Card>
        <Body>Runner profile</Body>
        <Title>{s.user.name}</Title>
        <Body>
          Windhoek Central ·{" "}
          {s.approval === "approved" ? "Verified runner account" : "Verification in progress"}
        </Body>
        <Body>Services active · {s.offered.length}</Body>
        <Body>Payout status · Weekly Friday</Body>
      </Card>
      <Title>Services you offer</Title>
      <Body>At least one service must stay on.</Body>
      {(["ride", "delivery", "errand", "truck"] as const).map((id) => (
        <Choice
          key={id}
          label={id === "ride" ? "Taxi" : s.services[id].label}
          selected={s.offered.includes(id)}
          onPress={() => s.toggleOffered(id)}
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
              onPress={() => s.toggleRide(r.label)}
            />
          ))}
          <Body>At least one ride category must stay selected.</Body>
        </Card>
      )}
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
      <Choice label="Update payout details" onPress={() => router.push("/runner/payout-details")} />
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
    </Page>
  );
}

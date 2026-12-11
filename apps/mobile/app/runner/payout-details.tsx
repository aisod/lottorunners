import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";

export default function PayoutDetails() {
  const s = useStore();
  return (
    <Page title="Payout details">
      <Card>
        <Title>Weekly payout account</Title>
        <Body>•••• 1234</Body>
        <Body>Bank name · Mock bank</Body>
        <Body>Account holder name · {s.user.name}</Body>
        <Body>Branch code · Hidden</Body>
      </Card>
      <Body muted>Banking placeholder · Only a masked mock account is available.</Body>
      <Button
        label="Save payout details"
        onPress={() => {
          s.setBankPreview(true);
          router.replace("/runner/settings");
        }}
      />
    </Page>
  );
}

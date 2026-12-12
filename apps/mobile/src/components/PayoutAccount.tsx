import { maskedSuffix, digitsOnly } from "../format";
import { Field } from "../ui/Forms";
import { Card, Body } from "../ui";
import { useStore } from "../store";

export function PayoutAccount({
  suffix,
  onChange,
}: {
  suffix: string;
  onChange: (value: string) => void;
}) {
  const { user } = useStore();
  return (
    <Card>
      <Body>Account holder · {user.name}</Body>
      <Body>Weekly payout account · {maskedSuffix(suffix)}</Body>
      <Field
        label="Account number (last 4 digits only)"
        keyboardType="number-pad"
        maxLength={4}
        value={suffix}
        onChangeText={(text) => onChange(digitsOnly(text).slice(0, 4))}
      />
      <Body muted>
        This suffix is for reference. Bank verification and payouts · Not available yet.
      </Body>
    </Card>
  );
}

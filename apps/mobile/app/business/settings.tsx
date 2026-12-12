import { useState } from "react";
import { useStore } from "../../src/store";
import { Page, Field } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { AccountActions } from "../../src/components/AccountActions";

export default function BusinessSettings() {
  const s = useStore();
  const [fields, setFields] = useState(s.company);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  function edit(key: keyof typeof fields, value: string) {
    setSaved(false);
    setError("");
    setFields((f) => ({ ...f, [key]: value }));
  }
  return (
    <Page title="Business profile">
      <Card>
        <Body>Workspace identity</Body>
        <Title>{s.company.company}</Title>
        <Body>Billing inbox · {s.company.billingEmail}</Body>
        <Body>Default cost center · {s.company.costCenter || "—"}</Body>
      </Card>
      <Title>Official business info</Title>
      <Field
        label="Registered name"
        value={fields.company}
        onChangeText={(v) => edit("company", v)}
      />
      <Field label="VAT / tax ID" editable={false} placeholder="Mock tax identifier · hidden" />
      <Title>Billing &amp; contact</Title>
      <Field
        label="Billing email"
        keyboardType="email-address"
        value={fields.billingEmail}
        onChangeText={(v) => edit("billingEmail", v)}
      />
      <Field
        label="Default cost center code"
        value={fields.costCenter}
        onChangeText={(v) => edit("costCenter", v)}
      />
      <Title>Approval policy</Title>
      <Field
        label="Spend & approval policy notes"
        multiline
        value={fields.policy}
        onChangeText={(v) => edit("policy", v)}
      />
      <Body>{error}</Body>
      <Button
        label={saved ? "Saved" : "Save changes"}
        onPress={async () => {
          if (!fields.company.trim()) return setError("Enter a registered name.");
          if (!/^\S+@\S+\.\S+$/.test(fields.billingEmail.trim()))
            return setError("Enter a valid billing email.");
          try {
            await s.saveWorkspace({
              ...fields,
              company: fields.company.trim(),
              billingEmail: fields.billingEmail.trim(),
            });
            setSaved(true);
          } catch (e) {
            setError(e instanceof Error ? e.message : "Could not save changes.");
          }
        }}
      />
      <AccountActions />
    </Page>
  );
}

import { SavedPlaces } from "../../src/components/SavedPlaces";
import { router } from "expo-router";
import { LoadState } from "../../src/ui/LoadState";
import { useState } from "react";
import { useStore } from "../../src/store";
import { Page, Field, Choice, ErrorText, useAction } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { AccountActions } from "../../src/components/AccountActions";

export default function BusinessSettings() {
  const { organization } = useStore();
  return (
    <Page title="Business profile">
      <Choice label="Notifications" onPress={() => router.push("/notifications")} />
      <Choice label="Help" onPress={() => router.push("/help")} />
      <LoadState state={organization}>
        <BusinessForm />
      </LoadState>
    </Page>
  );
}
function BusinessForm() {
  const s = useStore();
  const [fields, setFields] = useState(s.company);

  const [saved, setSaved] = useState(false);
  const {
    run: save,
    busy,
    error,
  } = useAction(async () => {
    if (!fields.company.trim()) throw new Error("Enter a registered name.");
    if (!/^\S+@\S+\.\S+$/.test(fields.billingEmail.trim()))
      throw new Error("Enter a valid billing email.");

    await s.saveWorkspace({
      ...fields,
      company: fields.company.trim(),
      billingEmail: fields.billingEmail.trim(),
    });
    setSaved(true);
  }, "Could not save changes.");
  function edit(key: keyof typeof fields, value: string) {
    setSaved(false);

    setFields((f) => ({ ...f, [key]: value }));
  }
  return (
    <>
      <Card>
        <Body>Workspace identity</Body>
        <Title>{s.company.company}</Title>
        <Body>Billing inbox · {s.company.billingEmail}</Body>
        <Body>Default cost center · {s.company.costCenter || "—"}</Body>
      </Card>
      <Title>Official business info</Title>
      <Field
        label="Registered name"
        editable={!busy}
        value={fields.company}
        onChangeText={(v) => edit("company", v)}
      />
      <ErrorText message={error.includes("registered name") ? error : ""} />
      <Body muted>VAT registration · Not available yet</Body>
      <Title>Billing &amp; contact</Title>
      <Field
        label="Billing email"
        keyboardType="email-address"
        editable={!busy}
        value={fields.billingEmail}
        onChangeText={(v) => edit("billingEmail", v)}
      />
      <ErrorText message={error.includes("billing email") ? error : ""} />
      <Field
        label="Default cost center code"
        editable={!busy}
        value={fields.costCenter}
        onChangeText={(v) => edit("costCenter", v)}
      />
      <Title>Approval policy</Title>
      <Field
        label="Spend & approval policy notes"
        multiline
        editable={!busy}
        value={fields.policy}
        onChangeText={(v) => edit("policy", v)}
      />
      <ErrorText message={!error.startsWith("Enter") ? error : ""} />
      <Button label={saved ? "Saved" : "Save changes"} onPress={save} disabled={busy} />
      <Title>Dispatch addresses</Title>
      <SavedPlaces />
      <AccountActions />
    </>
  );
}

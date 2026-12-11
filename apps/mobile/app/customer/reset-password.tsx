import { useState } from "react";
import { router } from "expo-router";
import { Page, Field } from "../../src/ui/Forms";
import { Button, Body } from "../../src/ui";

export default function ResetPassword() {
  const [saved, setSaved] = useState(false);
  return (
    <Page title="Set a new password">
      <Body>Visual password reset preview</Body>
      <Field label="New password" placeholder="••••••••" editable={false} />
      <Field label="Confirm password" placeholder="••••••••" editable={false} />
      <Button label="Update password" onPress={() => setSaved(true)} />
      {saved && <Body>Preview complete. No account was updated.</Body>}
      <Button label="Back to sign in" onPress={() => router.replace("/customer/welcome")} />
    </Page>
  );
}

import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { useAction, Page, Field, ErrorText } from "../../src/ui/Forms";
import { Button, Body } from "../../src/ui";
export default function ForgotPassword() {
  const { account } = useStore(),
    [email, setEmail] = useState(""),
    [sent, setSent] = useState(false);
  const {
    run: send,
    busy,
    error,
  } = useAction(async () => {
    setSent(false);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new Error("Enter a valid email address.");
    await account.requestReset(email.trim());
    setSent(true);
  }, "Could not send reset link.");
  return (
    <Page title="Forgot your password">
      <Field
        label="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={(v) => {
          setSent(false);
          setEmail(v);
        }}
      />
      <ErrorText message={error} />
      <Button disabled={busy} label="Send Reset Link" onPress={send} />
      {sent && <Body>If your account exists, open the reset link on this device.</Body>}

      <Button label="Back to sign in" onPress={() => router.replace("/customer/signin")} />
    </Page>
  );
}

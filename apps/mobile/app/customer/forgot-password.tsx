import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Field, ErrorText } from "../../src/ui/Forms";
import { Button, Body } from "../../src/ui";
export default function ForgotPassword() {
  const { account } = useStore(),
    [email, setEmail] = useState(""),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function send() {
    if (busy) return;
    setError("");
    setSent(false);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    setBusy(true);
    try {
      await account.requestReset(email.trim());
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send reset link.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page title="Forgot your password">
      <Field
        label="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <Button disabled={busy} label="Send Reset Link" onPress={send} />
      {sent && <Body>If your account exists, open the reset link on this device.</Body>}
      <ErrorText message={error} />
      <Button label="Back to sign in" onPress={() => router.replace("/customer/signin")} />
    </Page>
  );
}

import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field, ErrorText } from "../../src/ui/Forms";
import { Button, Body } from "../../src/ui";

export default function ForgotPassword() {
  const s = useStore();
  const [email, setEmail] = useState(s.user.email);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  return (
    <Page title="Forgot your password">
      <Body>Reset link preview · No email will be sent.</Body>
      <Field
        label="Email"
        value={email}
        autoCapitalize="none"
        keyboardType="email-address"
        onChangeText={setEmail}
      />
      <ErrorText message={error} />
      <Button
        label="Send Reset Link"
        onPress={() => {
          if (!email.trim()) return setError("Email is required.");
          setError("");
          setSent(true);
        }}
      />
      {sent && (
        <Choice
          label="Open mock reset link"
          onPress={() => router.push("/customer/reset-password")}
        />
      )}
      <Button label="Back to sign in" onPress={() => router.replace("/customer/welcome")} />
    </Page>
  );
}

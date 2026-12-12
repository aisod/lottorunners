import { useState, useEffect } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Page, Field, ErrorText } from "../../src/ui/Forms";
import { useStore } from "../../src/store";
import { Button, Body } from "../../src/ui";
export default function ResetPassword() {
  const { account } = useStore();
  const { code, sb_flow_id } = useLocalSearchParams<{ code?: string; sb_flow_id?: string }>();
  const [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (code)
      void account
        .exchangeCode(code, sb_flow_id)
        .catch(() => setError("Reset link invalid or expired. Request another link."));
  }, [code, sb_flow_id]);
  async function save() {
    if (busy) return;
    if (password.length < 8 || password !== confirm)
      return setError("Enter matching passwords of at least eight characters.");
    setBusy(true);
    setError("");
    try {
      await account.resetPassword(password);
      setPassword("");
      setConfirm("");
      router.replace("/customer/signin");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Password reset failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page title="Set a new password">
      {account.recovering ? (
        <>
          <Field secureTextEntry label="New password" value={password} onChangeText={setPassword} />
          <Field
            secureTextEntry
            label="Confirm password"
            value={confirm}
            onChangeText={setConfirm}
          />
          <Button disabled={busy} label="Update password" onPress={save} />
        </>
      ) : (
        <Body>Open the reset link sent to your email on this device.</Body>
      )}
      <ErrorText message={error} />
      <Button
        label={account.recovering ? "Cancel password reset" : "Request another link"}
        onPress={async () => {
          if (account.recovering) {
            try {
              await account.signOut();
            } catch {
              setError("Could not sign out.");
              return;
            }
          }
          router.replace("/customer/forgot-password");
        }}
      />
    </Page>
  );
}

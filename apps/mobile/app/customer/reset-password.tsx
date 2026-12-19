import { AccountActions } from "../../src/components/AccountActions";
import { useState, useEffect } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { useAction, Page, Field, ErrorText } from "../../src/ui/Forms";
import { useStore } from "../../src/store";
import { Button, Body } from "../../src/ui";
export default function ResetPassword() {
  const { account } = useStore();
  const { code, sb_flow_id } = useLocalSearchParams<{ code?: string; sb_flow_id?: string }>();
  const [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [linkError, setError] = useState("");
  useEffect(() => {
    if (code)
      void account
        .exchangeCode(code, sb_flow_id)
        .catch(() => setError("Reset link invalid or expired. Request another link."));
  }, [code, sb_flow_id]);
  const {
    run: save,
    busy,
    error,
  } = useAction(async () => {
    if (password.length < 8 || password !== confirm)
      throw new Error("Enter matching passwords of at least eight characters.");
    await account.resetPassword(password);
    setPassword("");
    setConfirm("");
    router.replace("/customer/signin");
  }, "Password reset failed.");
  return (
    <Page title="Set a new password">
      {account.recovering ? (
        <>
          <Field secureTextEntry autoComplete="new-password" label="New password" value={password} onChangeText={setPassword} />
          <Field
            secureTextEntry
            autoComplete="new-password"
            label="Confirm password"
            value={confirm}
            onChangeText={setConfirm}
          />
          <ErrorText message={error} />
          <Button disabled={busy} label="Update password" onPress={save} />
        </>
      ) : (
        <Body>Open the reset link sent to your email on this device.</Body>
      )}
      <ErrorText message={linkError} />
      {account.recovering ? (
        <AccountActions
          signOutOnly
          label="Cancel password reset"
          afterSignOut={() => router.replace("/customer/forgot-password")}
        />
      ) : (
        <Button
          label="Request another link"
          onPress={() => router.replace("/customer/forgot-password")}
        />
      )}
    </Page>
  );
}

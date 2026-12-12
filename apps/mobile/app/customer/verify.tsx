import { useState, useEffect } from "react";
import { Redirect } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Field, ErrorText } from "../../src/ui/Forms";
import { Button, Body } from "../../src/ui";
export default function Verify() {
  const { account } = useStore(),
    [digits, setDigits] = useState(""),
    [seconds, setSeconds] = useState(54),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!seconds) return;
    const t = setTimeout(() => setSeconds((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);
  if (!account.phoneChallenge) return <Redirect href="/customer/signin" />;
  async function submit(resend: boolean) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      if (resend) {
        await (account.phoneType === "phone_change" ? account.linkPhone : account.beginPhone)(
          account.phoneChallenge,
        );
        setSeconds(54);
        setDigits("");
      } else {
        if (digits.length !== 6) throw new Error("Enter the six-digit code.");
        await account.verifyPhone(digits);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verification failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page title="Verify your account">
      <Body>
        Enter the code sent to the mobile number ending in {account.phoneChallenge.slice(-4)}.
      </Body>
      <Field
        label="Verification code"
        keyboardType="number-pad"
        autoComplete="sms-otp"
        maxLength={6}
        value={digits}
        onChangeText={(v) => setDigits(v.replace(/\D/g, ""))}
      />
      <ErrorText message={error} />
      <Button label="Verify" disabled={busy} onPress={() => submit(false)} />
      <Button
        disabled={busy || seconds > 0}
        label={seconds ? "Resend in " + seconds + "s" : "Resend Code"}
        onPress={() => submit(true)}
      />
    </Page>
  );
}

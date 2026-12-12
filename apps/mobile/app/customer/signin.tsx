import { useEffect, useState } from "react";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Field, Choice, ErrorText } from "../../src/ui/Forms";
import { Button, Body } from "../../src/ui";
export default function SignIn() {
  const { account } = useStore();
  const { code, sb_flow_id } = useLocalSearchParams<{ code?: string; sb_flow_id?: string }>();
  const [confirmedCode, setConfirmedCode] = useState("");
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [phone, setPhone] = useState(""),
    [sms, setSms] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!code) return;
    let active = true;
    void account.exchangeCode(code, sb_flow_id).then(
      () => {
        if (active) setConfirmedCode(code);
      },
      () => {
        if (active) setError("This confirmation link is invalid or expired.");
      },
    );
    return () => {
      active = false;
    };
  }, [code, sb_flow_id]);
  if (code && confirmedCode === code && account.signedIn) return <Redirect href="/" />;
  async function submit() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      if (sms) {
        const digits = phone.replace(/\D/g, "").replace(/^(264|0)/, "");
        if (!/^8[156]\d{7}$/.test(digits)) throw new Error("Enter a valid Namibia mobile number.");
        await account.beginPhone("+264" + digits);
        router.push("/customer/verify");
      } else {
        if (!email.trim() || !password) throw new Error("Enter your email and password.");
        await account.signIn(email.trim(), password);
        setPassword("");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page title="Welcome back">
      {account.configured ? (
        <>
          {sms ? (
            <Field
              label="Mobile number"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />
          ) : (
            <>
              <Field
                label="Email"
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
              <Field
                label="Password"
                autoCapitalize="none"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
            </>
          )}
          <Button
            label={sms ? "Send verification code" : "Sign in"}
            disabled={busy}
            onPress={submit}
          />
          <Choice
            label={sms ? "Use email and password" : "Sign in with a phone code"}
            onPress={() => {
              setSms(!sms);
              setError("");
            }}
          />
          <Choice
            label="Forgot your password?"
            onPress={() => router.push("/customer/forgot-password")}
          />
          <Choice label="Create account" onPress={() => router.push("/customer/welcome")} />
        </>
      ) : (
        <>
          <Body>Local demo · sample data</Body>
          <Button label="Open customer demo" onPress={() => account.setMockSignedIn(true)} />
        </>
      )}
      <ErrorText message={error} />
      {code && account.signedIn && (
        <Button label="Back to account" onPress={() => router.replace("/")} />
      )}
    </Page>
  );
}

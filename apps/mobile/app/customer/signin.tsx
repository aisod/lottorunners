import { toNamibiaE164 } from "../../src/format";
import { useEffect, useState } from "react";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useStore } from "../../src/store";
import { useAction, Field, ErrorText } from "../../src/ui/Forms";
import { AccountEntry, EntryLink } from "../../src/components/AccountEntry";
import { Button, Body } from "../../src/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "../../src/ui/theme";
export default function SignIn() {
  const { account } = useStore();
  const { exchangeCode } = account;
  const { code, sb_flow_id } = useLocalSearchParams<{ code?: string; sb_flow_id?: string }>();
  const [confirmedCode, setConfirmedCode] = useState("");
  const [email, setEmail] = useState(account.sessionEnded?.email ?? ""),
    [password, setPassword] = useState(""),
    [phone, setPhone] = useState(""),
    [sms, setSms] = useState(false),
    [linkError, setError] = useState("");
  useEffect(() => {
    if (!code) return;
    let active = true;
    void exchangeCode(code, sb_flow_id).then(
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
  }, [code, sb_flow_id, exchangeCode]);
  const {
    run: submit,
    busy,
    error,
    clearError,
  } = useAction(async () => {
    if (sms) {
      const digits = toNamibiaE164(phone);
      if (!digits) throw new Error("Enter a valid Namibia mobile number.");
      await account.beginPhone(digits);
      router.push("/customer/verify");
    } else {
      if (!email.trim() || !password) throw new Error("Enter your email and password.");
      await account.signIn(email.trim(), password);
      setPassword("");
    }
  }, "Sign-in failed.");
  if (code && confirmedCode === code && account.signedIn) return <Redirect href="/" />;
  return (
    <AccountEntry title="Welcome back">
      <View style={styles.methods} accessibilityRole="radiogroup">
        {(["Email", "Phone"] as const).map((method) => {
          const selected = sms === (method === "Phone");
          return (
            <Pressable
              key={method}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              disabled={busy}
              style={[styles.method, selected && styles.selected]}
              onPress={() => {
                clearError();
                setSms(method === "Phone");
              }}
            >
              <Text style={[styles.methodLabel, selected && styles.activeLabel]}>{method}</Text>
            </Pressable>
          );
        })}
      </View>
      {sms ? (
        <Field
          label="Mobile number"
          editable={account.configured && !busy}
          autoComplete="tel"
          keyboardType="phone-pad"
          placeholder="081 123 4567"
          value={phone}
          onChangeText={setPhone}
        />
      ) : (
        <>
          <Field
            label="Email address"
            editable={account.configured && !busy}
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
          />
          <Field
            label="Password"
            autoCapitalize="none"
            editable={account.configured && !busy}
            autoComplete="current-password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={submit}
            returnKeyType="go"
          />
        </>
      )}
      {!sms && account.configured && (
        <View style={styles.recovery}>
          <EntryLink
            label="Forgot password?"
            onPress={() => router.push("/customer/forgot-password")}
          />
        </View>
      )}
      {__DEV__ && !account.configured && (
        <Body muted>
          Sign-in is unavailable right now. You can explore the customer preview below.
        </Body>
      )}
      <ErrorText message={error || linkError || (account.sessionEnded ? "Your session ended. Sign in again." : "")} />
      <Button
        label={
          busy
            ? sms
              ? "Sending code…"
              : "Signing in…"
            : sms
              ? "Send verification code"
              : "Sign in"
        }
        disabled={!account.configured || busy}
        forward
        onPress={submit}
      />
      <View style={styles.links}>
        <EntryLink label="Create an account" onPress={() => router.push("/customer/welcome")} />
        {__DEV__ && !account.configured && (
          <EntryLink label="Customer preview" onPress={() => account.setMockSignedIn(true)} />
        )}
      </View>
      <EntryLink label="Back to landing" onPress={() => router.dismissTo("/customer/landing")} />
      {code && account.signedIn && (
        <Button label="Back to account" onPress={() => router.replace("/")} />
      )}
    </AccountEntry>
  );
}

const styles = StyleSheet.create({
  methods: {
    flexDirection: "row",
    gap: 4,
    padding: 4,
    backgroundColor: colors.soft,
    borderRadius: 999,
  },
  method: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 999,
  },
  selected: { backgroundColor: colors.canvas },
  methodLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.body },
  activeLabel: { fontFamily: fonts.bold, color: colors.primary },
  links: { flexDirection: "row", justifyContent: "space-between", gap: 8, flexWrap: "wrap" },
  recovery: { alignSelf: "flex-end" },
});

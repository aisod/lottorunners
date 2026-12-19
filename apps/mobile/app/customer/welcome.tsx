import { toNamibiaE164 } from "../../src/format";
import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { useAction, Field, ErrorText } from "../../src/ui/Forms";
import { Button, SectionTitle, Body, Chip } from "../../src/ui";
import { View } from "react-native";
import { validateSignup, signupDraft } from "../../src/signup-form";
import { AccountEntry, EntryLink } from "../../src/components/AccountEntry";

export default function Welcome() {
  const s = useStore();
  const [role, setRole] = useState<"customer" | "runner" | "business">(signupDraft.role);
  const [message, setMessage] = useState("");
  const [name, setName] = useState(signupDraft.name);
  const [email, setEmail] = useState(signupDraft.email),
    [phone, setPhone] = useState(signupDraft.phone),
    [password, setPassword] = useState(signupDraft.password),
    [confirm, setConfirm] = useState(signupDraft.confirm);
  Object.assign(signupDraft, { role, name, email, phone, password, confirm });
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted ? validateSignup({ role, name, email, phone, password, confirm }) : {};
  const {
    run: submit,
    busy,
    error,
  } = useAction(async () => {
    const mobile = toNamibiaE164(phone);
    setMessage("");
    const signedIn = await s.account.register(email.trim(), password, mobile!, role, name);
    setPassword("");
    setConfirm("");
    Object.assign(signupDraft, { name: "", email: "", phone: "", password: "", confirm: "" });
    if (!signedIn) setMessage("Check your email to confirm your account.");
  }, "Registration failed.");
  return (
    <AccountEntry title="Create an account" detail="Choose how you’ll use Lotto Runners.">
      <SectionTitle>Account type</SectionTitle>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {(["customer", "runner", "business"] as const).map((r) => (
          <Chip
            key={r}
            label={r.charAt(0).toUpperCase() + r.slice(1)}
            selected={role === r}
            onPress={() => setRole(r)}
          />
        ))}
      </View>

      <Field
        error={errors.name}
        label={role === "business" ? "Company name" : "Full name"}
        autoComplete={role === "business" ? undefined : "name"}
        maxLength={120}
        value={name}
        editable={s.account.configured && !busy}
        onChangeText={setName}
      />
      <Field
        error={errors.email}
        label="Email address"
        autoComplete="email"
        autoCorrect={false}
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        editable={s.account.configured && !busy}
        onChangeText={setEmail}
      />
      <Field
        error={errors.phone}
        label="Mobile number"
        autoComplete="tel"
        keyboardType="phone-pad"
        value={phone}
        editable={s.account.configured && !busy}
        onChangeText={setPhone}
      />
      <Field
        error={errors.password}
        label="Password"
        secureTextEntry
        value={password}
        editable={s.account.configured && !busy}
        onChangeText={setPassword}
        autoComplete="new-password"
      />
      <Body muted>Use at least eight characters for your password.</Body>
      <Field
        error={errors.confirm}
        label="Confirm password"
        secureTextEntry
        value={confirm}
        editable={s.account.configured && !busy}
        onChangeText={setConfirm}
        autoComplete="new-password"
      />
      {!s.account.configured && (
        <Body muted>Account creation is currently unavailable. Please try again later.</Body>
      )}
      <ErrorText message={error} />
      {!!message && <Body>{message}</Body>}
      <Button
        forward
        disabled={busy || !s.account.configured}
        label={busy ? "Creating account…" : "Create account"}
        onPress={() => {
          setSubmitted(true);
          if (!Object.keys(validateSignup({ role, name, email, phone, password, confirm })).length) void submit();
        }}
      />
      <EntryLink
        label="Already have an account? Sign in"
        onPress={() => router.dismissTo("/customer/signin")}
      />
      <EntryLink label="Back" onPress={() => router.dismissTo("/customer/landing")} />
    </AccountEntry>
  );
}

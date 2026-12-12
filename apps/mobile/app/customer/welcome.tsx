import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field } from "../../src/ui/Forms";
import { Button, Title, Body } from "../../src/ui";

export default function Welcome() {
  const s = useStore();
  const [role, setRole] = useState<"customer" | "runner" | "business">("customer");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState(""),
    [phone, setPhone] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (busy) return;
    const mobile = phone.replace(/\D/g, "").replace(/^(264|0)/, "");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setMessage("Enter a valid email address.");
    if (!/^8[156]\d{7}$/.test(mobile)) return setMessage("Enter a valid Namibia mobile number.");
    if (password.length < 8 || password !== confirm)
      return setMessage("Enter matching passwords of at least eight characters.");
    setBusy(true);
    setMessage("");
    try {
      const signedIn = await s.account.register(email.trim(), password, "+264" + mobile, role);
      setPassword("");
      setConfirm("");
      if (!signedIn) setMessage("Check your email to confirm your account.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page title="Create account">
      <Body>Join Lotto Runners in a few steps</Body>

      <Field
        label="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <Field label="Mobile number" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
      <Field
        label="Password"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
      />
      <Field
        label="Confirm password"
        secureTextEntry
        value={confirm}
        onChangeText={setConfirm}
        placeholder="••••••••"
      />
      <Title>Register as</Title>
      {(["runner", "business"] as const).map((r) => (
        <Choice
          key={r}
          label={r === "runner" ? "Runner" : "Business"}
          selected={role === r}
          onPress={() => setRole(role === r ? "customer" : r)}
        />
      ))}
      <Button disabled={busy} label="Sign up" onPress={submit} />
      <Choice label="Sign in" onPress={() => router.replace("/customer/signin")} />
      <Choice
        label="Forgot your password?"
        onPress={() => router.push("/customer/forgot-password")}
      />
      <Body>{message}</Body>
    </Page>
  );
}

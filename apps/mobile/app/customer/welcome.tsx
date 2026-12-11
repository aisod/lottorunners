import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field } from "../../src/ui/Forms";
import { Button, Title, Body } from "../../src/ui";

export default function Welcome() {
  const s = useStore();
  const [role, setRole] = useState<"customer" | "runner" | "business">("customer");
  const [message, setMessage] = useState("");
  return (
    <Page title="Create account">
      <Body>Join Lotto Runners in a few steps</Body>
      <Body muted>Visual sign-up preview · mock details only</Body>
      <Field label="Email" editable={false} value={s.user.email} />
      <Field label="Mobile number" editable={false} value={s.user.phone} />
      <Field label="Password" editable={false} placeholder="••••••••" />
      <Field label="Confirm password" editable={false} placeholder="••••••••" />
      <Title>Register as</Title>
      {(["runner", "business"] as const).map((r) => (
        <Choice
          key={r}
          label={r === "runner" ? "Runner" : "Business"}
          selected={role === r}
          onPress={() => setRole(role === r ? "customer" : r)}
        />
      ))}
      <Button
        label="Sign up"
        onPress={() => router.push({ pathname: "/customer/verify", params: { role } })}
      />
      <Choice
        label="Sign in"
        onPress={() => setMessage("Sign-in is unavailable in this preview.")}
      />
      <Choice
        label="Forgot your password?"
        onPress={() => router.push("/customer/forgot-password")}
      />
      <Body>{message}</Body>
    </Page>
  );
}

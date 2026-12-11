import { useState, useEffect } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { useStore } from "../../src/store";
import { Page, ErrorText } from "../../src/ui/Forms";
import { Button, Body } from "../../src/ui";
import { View, Text, Pressable } from "react-native";
export default function Verify() {
  const s = useStore();
  const { role } = useLocalSearchParams<{ role?: string }>();
  const [digits, setDigits] = useState("");
  const [seconds, setSeconds] = useState(54);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  return (
    <Page title="Verify your account">
      <Body>Mock verification for +264 81 ••• ••••. No code is sent.</Body>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Fill six mock digits"
        onPress={() => setDigits("123456")}
      >
        <View style={{ flexDirection: "row", gap: 4 }}>
          {Array.from({ length: 6 }, (_, i) => (
            <Text
              key={i}
              style={{
                flex: 1,
                textAlign: "center",
                paddingVertical: 14,
                borderWidth: 1,
                borderRadius: 8,
              }}
            >
              {digits[i] ?? "–"}
            </Text>
          ))}
        </View>
      </Pressable>
      <Button
        label="Verify"
        onPress={() => {
          if (!digits) return setError("Tap the code boxes to preview a six-digit code.");
          s.setRole(role === "runner" || role === "business" ? role : "customer");
          router.replace("/");
        }}
      />
      <ErrorText message={error} />
      <Button
        label="Resend Code"
        onPress={() => {
          setSeconds(54);
          setDigits("");
        }}
      />
      <Body>Resend in 00:{String(seconds).padStart(2, "0")}</Body>
      {role !== "runner" && role !== "business" && (
        <Button label="Continue as guest →" onPress={() => router.replace("/")} />
      )}
    </Page>
  );
}

import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useSegments } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useState, useRef, type ReactNode } from "react";
import { Screen, Body } from "./index";
import { JourneyBanner } from "./JourneyBanner";
import { colors, fonts } from "./theme";
import { toUserMessage } from "../errors";
import { useNetwork } from "../network";
import { offlineActionMessage } from "../network-status";

export function Page({
  title,
  children,
  step,
  footer,
}: {
  title: string;
  children: ReactNode;
  step?: string;
  footer?: ReactNode;
}) {
  const tabRoot = useSegments()[0] === "(tabs)";
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <Screen footer={footer}>
        <JourneyBanner
          compact
          title={title}
          step={step}
          onBack={
            tabRoot ? undefined : () => (router.canGoBack() ? router.back() : router.replace("/"))
          }
        />
        {children}
      </Screen>
    </SafeAreaView>
  );
}
export function Field({
  label,
  error,
  secureTextEntry,
  ...props
}: TextInputProps & { label: string; error?: string }) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const visibilityAction = passwordVisible ? "Hide" : "Show";
  return (
    <View style={{ gap: 4 }}>
      <Body>{label}</Body>
      <View style={secureTextEntry && styles.passwordField}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.body}
          autoCapitalize={secureTextEntry ? "none" : undefined}
          autoCorrect={secureTextEntry ? false : undefined}
          spellCheck={secureTextEntry ? false : undefined}
          {...props}
          secureTextEntry={secureTextEntry && !passwordVisible}
          style={[
            styles.input,
            props.multiline && { minHeight: 80, textAlignVertical: "top" },
            secureTextEntry && styles.passwordInput,
            props.style,
          ]}
        />
        {secureTextEntry && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visibilityAction + " " + label.toLowerCase()}
            onPress={() => setPasswordVisible((visible) => !visible)}
            style={({ pressed }) => [
              styles.passwordToggle,
              pressed && { backgroundColor: colors.primarySoft },
            ]}
          >
            <Ionicons
              name={passwordVisible ? "eye-off-outline" : "eye-outline"}
              size={22}
              color={colors.body}
              accessible={false}
            />
          </Pressable>
        )}
      </View>
      {error ? <ErrorText message={error} /> : null}
    </View>
  );
}
export function Choice({
  label,
  art,
  detail,
  selected,
  disabled = false,
  onPress,
  children,
}: {
  label: string;
  art?: ReactNode;
  detail?: string;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
  children?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole={selected === undefined ? "button" : "radio"}
      disabled={disabled}
      accessibilityState={{ selected, disabled }}
      onPress={onPress}
      style={[styles.choice, selected && styles.selected, disabled && { opacity: 0.6 }]}
    >
      {art ? (
        <View style={styles.header}>
          {art}
          <Text style={[styles.label, { flex: 1 }]}>{label}</Text>
        </View>
      ) : (
        <Text style={styles.label}>{label}</Text>
      )}
      {detail ? <Body muted>{detail}</Body> : null}
      {children}
    </Pressable>
  );
}
export function ErrorText({ message }: { message: string }) {
  return message ? (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{ color: colors.danger }}
    >
      {message}
    </Text>
  ) : null;
}
const styles = StyleSheet.create({
  header: { flexDirection: "row", gap: 10, alignItems: "center" },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.soft,
    borderRadius: 12,
    padding: 12,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.text,
  },
  passwordField: { justifyContent: "center" },
  passwordInput: { paddingEnd: 56 },
  passwordToggle: {
    position: "absolute",
    end: 4,
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 12,
  },
  choice: {
    backgroundColor: colors.soft,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    minHeight: 44,
    padding: 16,
    gap: 5,
  },
  selected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  label: { fontSize: 16, color: colors.text, fontFamily: fonts.bold },
});

export function useAction<A extends unknown[]>(
  fn: (...args: A) => Promise<void>,
  _fallback: string,
) {
  const { online } = useNetwork();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function run(...args: A) {
    if (lock.current) return;
    const offline = offlineActionMessage(online);
    if (offline) {
      setError(offline);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await fn(...args);
    } catch (e) {
      setError(toUserMessage(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { run, busy, error, clearError: () => setError("") };
}

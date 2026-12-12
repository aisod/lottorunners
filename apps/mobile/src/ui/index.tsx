import type { ReactNode } from "react";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ROLES } from "../data";
import { devAutoLogin, useStore } from "../store";
import { colors } from "./theme";

/** Every screen starts with this: the dev role switcher on top, then a scrolling body. */
export function Screen({ children }: { children: ReactNode }) {
  const { account } = useStore();
  return (
    <View style={styles.screen}>
      {devAutoLogin && account.signedIn && <RoleSwitcher />}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        {children}
      </ScrollView>
    </View>
  );
}

/** Switch accounts only in a development build with auto-login enabled. */
function RoleSwitcher() {
  const { role, setRole } = useStore();
  return (
    <View style={styles.switcher}>
      {ROLES.map((r) => (
        <Pressable
          key={r}
          onPress={() => {
            if (r !== role) {
              setRole(r);
              router.replace("/");
            }
          }}
          accessibilityRole="button"
          accessibilityState={{ selected: r === role }}
          style={[styles.chip, r === role && styles.chipActive]}
        >
          <Text style={[styles.chipText, r === role && styles.chipTextActive]}>{r}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function Button({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.pressed]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Body({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return <Text style={[styles.text, muted && styles.muted]}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: 16, gap: 12 },
  switcher: { flexDirection: "row", gap: 6, paddingHorizontal: 16, paddingVertical: 8 },
  chip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12, color: colors.muted, textTransform: "capitalize" },
  chipTextActive: { color: "#fff", fontWeight: "700" },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 8,
  },
  button: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  pressed: { opacity: 0.7 },
  buttonText: { color: "#fff", fontWeight: "700" },
  title: { fontSize: 20, fontWeight: "700", color: colors.text },
  text: { fontSize: 14, color: colors.text },
  muted: { color: colors.muted },
});

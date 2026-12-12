import { View, Text, Pressable, StyleSheet } from "react-native";
import { router } from "expo-router";
import { switchableRoles } from "../dev-session";
import { useStore } from "../store";
import { colors } from "../ui/theme";
/** Switch accounts only in a development build with auto-login enabled. */
export function RoleSwitcher() {
  const { role, setRole } = useStore();
  return (
    <View style={styles.switcher}>
      {switchableRoles.map((r) => (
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

const styles = StyleSheet.create({
  switcher: { flexDirection: "row", gap: 6, paddingHorizontal: 16, paddingVertical: 8 },
  chip: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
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
});

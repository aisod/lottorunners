import { View, StyleSheet } from "react-native";
import { router } from "expo-router";
import { switchableRoles } from "../dev-session";
import { useStore } from "../store";
import { Chip } from "../ui";
/** Switch accounts only in a development build with auto-login enabled. */
export function RoleSwitcher() {
  const { role, setRole } = useStore();
  return (
    <View style={styles.switcher}>
      {switchableRoles.map((r) => (
        <Chip
          key={r}
          label={r[0].toUpperCase() + r.slice(1)}
          selected={r === role}
          onPress={() => {
            if (r !== role) {
              setRole(r);
              router.replace("/");
            }
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  switcher: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: 16, paddingVertical: 8 },
});

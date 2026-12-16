import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AccountEntry, EntryLink } from "../../src/components/AccountEntry";
import { BrandArt } from "../../src/components/BrandArt";
import { useStore } from "../../src/store";
import { Button } from "../../src/ui";
import { colors, fonts } from "../../src/ui/theme";

const services = [
  { label: "Errand", art: "errand", service: "errand" },
  { label: "Ride", art: "ride", service: "ride" },
  { label: "Delivery", art: "delivery", service: "delivery" },
  { label: "Truck", art: "smallTruck", service: "truck" },
] as const;

export default function Landing() {
  const { account, selectService } = useStore();
  return (
    <AccountEntry
      catalogue
      title={
        <>
          What do you{"\n"}
          <Text style={styles.accent}>need today?</Text>
        </>
      }
      detail="Four ways to get around Windhoek."
    >
      <View style={styles.grid}>
        {services.map(({ label, art, service }) => (
          <Pressable
            key={label}
            style={styles.tile}
            accessibilityRole="button"
            accessibilityLabel={label + ": sign in to book"}
            onPress={() => {
              selectService(service);
              router.push("/customer/signin");
            }}
          >
            <View style={styles.art}>
              <BrandArt name={art} size={78} />
            </View>
            <Text style={styles.label}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.actions}>
        <Button label="Sign in to book" forward onPress={() => router.push("/customer/signin")} />
        <View style={styles.links}>
          <EntryLink label="Create an account" onPress={() => router.push("/customer/welcome")} />
          {__DEV__ && !account.configured && (
            <EntryLink label="Customer preview" onPress={() => account.setMockSignedIn(true)} />
          )}
        </View>
      </View>
    </AccountEntry>
  );
}

const styles = StyleSheet.create({
  accent: { color: colors.primary },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: {
    flexBasis: "45%",
    flexGrow: 1,
    borderColor: colors.hairline,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
  },
  art: { alignItems: "center" },
  label: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  actions: { marginTop: "auto", paddingTop: 8, gap: 6 },
  links: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", columnGap: 12 },
});

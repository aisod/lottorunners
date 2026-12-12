import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "react-native-safe-area-context";
import { Body } from "../ui";
import { colors, fonts } from "../ui/theme";
import { BrandArt } from "./BrandArt";

export function AccountEntry({
  title,
  detail,
  children,
  catalogue = false,
}: {
  title: ReactNode;
  detail?: string;
  children: ReactNode;
  catalogue?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <View style={styles.masthead}>
            <BrandArt name="logo" size={52} />
            <Text style={styles.brand}>Lotto Runners</Text>
            {fontScale < 1.4 && (
              <View style={styles.city}>
                <Ionicons name="location-outline" size={16} color={colors.body} />
                <Text style={styles.cityName}>Windhoek</Text>
              </View>
            )}
          </View>
          <View style={styles.form}>
            {!catalogue && (
              <View style={styles.banner}>
                <Text style={styles.bannerTitle}>We run for you.</Text>
                <Text style={styles.bannerDetail}>Errands, rides and deliveries.</Text>
              </View>
            )}
            <View style={styles.heading}>
              <Text
                accessibilityRole="header"
                style={[styles.title, catalogue && styles.catalogueTitle]}
              >
                {title}
              </Text>
              {detail && <Body muted>{detail}</Body>}
            </View>
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function EntryLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={styles.link}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { flexGrow: 1, width: "100%", maxWidth: 560, alignSelf: "center" },
  masthead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  brand: {
    flexShrink: 1,
    fontFamily: fonts.heavy,
    fontSize: 20,
    color: colors.ink,
    letterSpacing: -0.6,
  },
  city: { marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: 4 },
  cityName: { fontFamily: fonts.medium, fontSize: 14, color: colors.body },
  title: {
    fontFamily: fonts.bold,
    fontSize: 30,
    lineHeight: 40,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  form: {
    flexGrow: 1,
    gap: 16,
    backgroundColor: colors.canvas,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 32,
  },
  catalogueTitle: { fontFamily: fonts.heavy, fontSize: 36, lineHeight: 44, letterSpacing: -1 },
  banner: { backgroundColor: colors.ink, borderRadius: 16, padding: 20, gap: 6 },
  bannerTitle: { color: colors.canvas, fontFamily: fonts.heavy, fontSize: 26 },
  bannerDetail: { color: colors.primarySoft, fontFamily: fonts.medium, fontSize: 15 },
  heading: { gap: 8 },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  linkText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
});

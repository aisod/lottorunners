import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { colors, fonts } from "./theme";

export function JourneyBanner({
  title,
  step,
  compact = false,
  onBack,
}: {
  title: string;
  step?: string;
  compact?: boolean;
  onBack?: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  return (
    <View style={[styles.hero, compact && styles.compact]}>
      {onBack && (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={styles.back}
        >
          <Ionicons name="arrow-back" color={colors.ink} size={20} />
        </Pressable>
      )}
      <View style={styles.copy}>
        {step && <Text style={styles.step}>{step}</Text>}
        <Text accessibilityRole="header" style={[styles.tagline, compact && styles.compactTitle]}>
          {title}
        </Text>
      </View>
      {width >= 320 && fontScale < 1.6 && (
        <View
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[styles.mapArt, compact && styles.compactArt]}
        >
          <View style={styles.streetGrid}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={[styles.streetAcross, { top: i * 36 }]} />
            ))}
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={[styles.streetDown, { left: i * 44 }]} />
            ))}
            <View style={styles.route} />
            <View style={styles.routeTail} />
            <View style={styles.origin} />
            <View style={styles.destination}>
              <Ionicons name="location-sharp" size={36} color={colors.canvas} />
            </View>
          </View>
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.canvas,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  copy: { flex: 1, gap: 4, paddingVertical: 16 },
  compact: { minHeight: 88, paddingLeft: 16 },
  compactTitle: { fontSize: 24, lineHeight: 32, letterSpacing: -0.5 },
  compactArt: { width: 72, height: 88 },
  step: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, color: colors.primarySoft },
  hero: {
    backgroundColor: colors.ink,
    borderRadius: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingLeft: 24,
    overflow: "hidden",
    minHeight: 152,
  },
  tagline: {
    fontFamily: fonts.bold,
    fontSize: 32,
    lineHeight: 40,
    color: colors.canvas,
    letterSpacing: -1,
  },
  mapArt: {
    width: "43%",
    height: 152,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
  },
  streetGrid: { width: 152, height: 152, transform: [{ rotate: "-14deg" }] },
  streetAcross: {
    position: "absolute",
    left: -32,
    right: -32,
    height: 3,
    backgroundColor: colors.body,
    opacity: 0.5,
  },
  streetDown: {
    position: "absolute",
    top: -32,
    bottom: -32,
    width: 3,
    backgroundColor: colors.body,
    opacity: 0.5,
  },
  route: {
    position: "absolute",
    left: 0,
    top: 72,
    width: 48,
    height: 40,
    borderLeftWidth: 5,
    borderTopWidth: 5,
    borderColor: colors.primary,
    borderTopLeftRadius: 8,
  },
  routeTail: {
    position: "absolute",
    left: 44,
    top: 36,
    width: 48,
    height: 41,
    borderLeftWidth: 5,
    borderTopWidth: 5,
    borderColor: colors.primary,
    borderTopLeftRadius: 8,
  },
  origin: {
    position: "absolute",
    left: -4,
    top: 104,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 4,
    borderColor: colors.canvas,
    backgroundColor: colors.primary,
  },
  destination: { position: "absolute", left: 74, top: 5, transform: [{ rotate: "14deg" }] },
});

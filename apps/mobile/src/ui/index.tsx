import { PermissionHost } from "./feedback/PermissionHost";
import Ionicons from "@expo/vector-icons/Ionicons";
import { STATUS_LABEL, type JobStatus } from "../data";
import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";

import {
  AccessibilityInfo,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { RoleSwitcher } from "../components/RoleSwitcher";
import { devAutoLogin } from "../dev-session";
import { resultsScrollY } from "../scroll-offset";
import { useStore } from "../store";
import { ScreenScrollContext } from "./scroll-context";
import { colors, fonts, shadow } from "./theme";

function useReduceMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      changed = true;
      setReduced(value);
    });
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active && !changed) setReduced(value);
    }).catch(() => undefined);
    return () => { active = false; subscription.remove(); };
  }, []);
  return reduced;
}

export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const { account, role } = useStore();
  const scroll = useRef<ScrollView>(null);
  const reducedMotion = useReduceMotion();
  const scrollToView = useCallback((view: View | null) => {
    const list = scroll.current;
    // The inner view must be passed as a native ref; the numeric node handle is rejected.
    const inner = (
      list as unknown as { getInnerViewRef?: () => View | null } | null
    )?.getInnerViewRef?.();
    if (!view || !list || !inner) return;
    view.measureLayout(
      inner,
      (_x, y) => list.scrollTo({ y: resultsScrollY(y), animated: !reducedMotion }),
      () => undefined,
    );
  }, [reducedMotion]);
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.screen}
    >
      {devAutoLogin && !account.configured && account.signedIn && role !== "customer" && (
        <RoleSwitcher />
      )}
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
      >
        <ScreenScrollContext.Provider value={scrollToView}>{children}</ScreenScrollContext.Provider>
      </ScrollView>
      {footer && <View style={styles.footer}>{footer}</View>}
      <PermissionHost />
    </KeyboardAvoidingView>
  );
}

type Icon = ComponentProps<typeof Ionicons>["name"];
const buttonColors = {
  primary: { idle: colors.primary, pressed: colors.primaryPressed },
  secondary: { idle: colors.canvas, pressed: colors.primarySoft },
  subtle: { idle: colors.soft, pressed: colors.primarySoft },
  floating: { idle: colors.canvas, pressed: colors.primarySoft },
  danger: { idle: colors.danger, pressed: colors.dangerPressed },
};

export function Card({
  children,
  variant = "plain",
}: {
  children: ReactNode;
  variant?: "plain" | "tinted" | "promo" | "booking";
}) {
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor:
            variant === "promo" ? colors.ink : variant === "tinted" ? colors.soft : colors.canvas,
        },
        variant === "booking" && shadow,
        variant === "promo" && { padding: 24 },
      ]}
    >
      {children}
    </View>
  );
}
export function Button({
  label,
  onPress,
  disabled = false,
  forward = false,
  variant = "primary",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  forward?: boolean;
  variant?: "primary" | "secondary" | "subtle" | "floating" | "danger";
}) {
  const dark = variant === "primary" || variant === "danger";
  const background = buttonColors[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        forward && {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        },
        {
          backgroundColor: pressed && !disabled ? background.pressed : background.idle,
          opacity: disabled ? 0.4 : 1,
        },
        variant === "secondary" && { borderWidth: 1, borderColor: colors.hairline },
        variant === "floating" && shadow,
      ]}
    >
      <Text
        style={[styles.buttonText, { flexShrink: 1, color: dark ? colors.canvas : colors.ink }]}
      >
        {label}
      </Text>
      {forward && (
        <Ionicons name="arrow-forward" size={20} color={dark ? colors.canvas : colors.ink} />
      )}
    </Pressable>
  );
}
export function Title({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <Text accessibilityRole="header" style={[styles.title, light && { color: colors.canvas }]}>
      {children}
    </Text>
  );
}
export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.section}>
      {children}
    </Text>
  );
}
export function Body({
  children,
  muted,
  selectable,
}: {
  children: ReactNode;
  muted?: boolean;
  selectable?: boolean;
}) {
  return (
    <Text selectable={selectable} style={[styles.text, muted && { color: colors.body }]}>
      {children}
    </Text>
  );
}
export function Chip({
  label,
  icon,
  art,
  selected = false,
  onPress,
}: {
  label: string;
  icon?: Icon;
  art?: ReactNode;
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: colors.primarySoft }]}
    >
      {art ??
        (icon && <Ionicons name={icon} size={20} color={selected ? colors.chipSelectedText : colors.ink} />)}
      <Text style={[styles.small, selected && { color: colors.chipSelectedText }]}>{label}</Text>
    </Pressable>
  );
}
export function ListRow({
  title,
  subtitle,
  value,
  icon,
  onPress,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  icon?: Icon;
  onPress?: () => void;
}) {
  const contents = (
    <>
      {icon && (
        <View style={styles.circle}>
          <Ionicons name={icon} color={colors.primary} size={20} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.small}>{title}</Text>
        {subtitle && <Body muted>{subtitle}</Body>}
      </View>
      {value && <Text style={[styles.small, { flexShrink: 1 }]}>{value}</Text>}
      {onPress && <Ionicons name="chevron-forward" size={16} color={colors.mute} />}
    </>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" style={styles.row} onPress={onPress}>
      {contents}
    </Pressable>
  ) : (
    <View style={styles.row}>{contents}</View>
  );
}
export function StatusPill({ status }: { status: JobStatus }) {
  const color =
    status === "pending"
      ? colors.warning
      : status === "completed"
        ? colors.success
        : status === "cancelled"
          ? colors.danger
          : colors.primary;
  return (
    <View style={[styles.chip, { alignSelf: "flex-start" }]}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text style={styles.small}>{STATUS_LABEL[status]}</Text>
    </View>
  );
}
export function Avatar({ name }: { name: string }) {
  return (
    <View style={[styles.circle, styles.avatar]}>
      <Text style={[styles.small, styles.avatarInitials]}>
        {name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((x) => x[0])
          .join("")
          .toUpperCase()}
      </Text>
    </View>
  );
}
export function EmptyState({
  message,
  action,
  icon = "file-tray-outline",
}: {
  message: string;
  action?: ReactNode;
  icon?: Icon;
}) {
  return (
    <View style={{ alignItems: "center", gap: 12, padding: 20 }}>
      <View style={styles.circle}>
        <Ionicons name={icon} size={22} color={colors.body} />
      </View>
      <Body muted>{message}</Body>
      {action}
    </View>
  );
}
export function Skeleton() {
  const opacity = useRef(new Animated.Value(1)).current;
  const reducedMotion = useReduceMotion();
  useEffect(() => {
    if (reducedMotion) { opacity.setValue(1); return; }
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity, reducedMotion]);
  return (
    <Animated.View
      accessibilityLabel="Loading"
      style={{ height: 64, borderRadius: 16, backgroundColor: colors.soft, opacity }}
    />
  );
}
export function Sheet({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        marginTop: -24,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        backgroundColor: colors.canvas,
        padding: 16,
        gap: 12,
      }}
    >
      <View
        style={{
          alignSelf: "center",
          height: 4,
          width: 40,
          borderRadius: 2,
          backgroundColor: colors.hairline,
        }}
      />
      {children}
    </View>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  body: { padding: 16, paddingBottom: 32, gap: 16 },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: colors.canvas,
    borderTopWidth: 1,
    borderColor: colors.hairline,
    gap: 4,
  },
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32, color: colors.ink },
  section: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: colors.ink },
  text: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, color: colors.ink },
  small: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.ink },
  card: { borderRadius: 16, padding: 16, gap: 8 },
  button: {
    minHeight: 52,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 20, textAlign: "center" },
  chip: {
    flexDirection: "row",
    gap: 8,
    borderRadius: 999,
    backgroundColor: colors.soft,
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    minHeight: 44,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
  },
  circle: {
    height: 44,
    width: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.soft,
  },
  avatar: { backgroundColor: colors.primary },
  avatarInitials: { color: colors.canvas },
});

export { ToastProvider, useToast } from './feedback/Toast';
export type { ToastOptions } from './feedback/Toast';
export { ConfirmSheet, ActionSheet } from './feedback/Sheets';

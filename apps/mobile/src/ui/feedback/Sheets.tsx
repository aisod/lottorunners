import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts } from "../theme";
import type { ReactNode } from "react";

type SheetProps = { visible: boolean; title: string; onClose: () => void; children: ReactNode };
function Sheet({ visible, title, onClose, children }: SheetProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <ScrollView bounces={false}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

type Action = { label: string; onPress: () => void; destructive?: boolean };
function SheetAction({ action, secondary = false }: { action: Action; secondary?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={action.onPress} style={[styles.action, secondary ? styles.secondary : { backgroundColor: action.destructive ? colors.danger : colors.primary }]}><Text style={[styles.actionText, secondary && { color: colors.ink }]}>{action.label}</Text></Pressable>;
}

export function ConfirmSheet({ visible, title, body, primary, secondary, onClose, children }: { visible: boolean; title: string; body: string; children?: ReactNode; primary: Action; secondary: Action; onClose: () => void }) {
  return <Sheet visible={visible} title={title} onClose={onClose}><Text style={styles.body}>{body}</Text>{children}<View style={styles.actions}><SheetAction action={primary} /><SheetAction action={secondary} secondary /></View></Sheet>;
}

export function ActionSheet({ visible, title, actions, onClose }: { visible: boolean; title: string; actions: Action[]; onClose: () => void }) {
  return <Sheet visible={visible} title={title} onClose={onClose}><View style={styles.actions}>{actions.map((action, index) => <SheetAction key={`${index}-${action.label}`} action={action} secondary={!action.destructive} />)}<SheetAction action={{ label: "Cancel", onPress: onClose }} secondary /></View></Sheet>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15, 23, 42, 0.55)" },
  sheet: { backgroundColor: colors.canvas, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 16, maxHeight: "85%" },
  title: { color: colors.ink, fontFamily: fonts.bold, fontSize: 20 },
  body: { color: colors.body, fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  actions: { gap: 8, paddingTop: 16 },
  action: { minHeight: 52, borderRadius: 999, alignItems: "center", justifyContent: "center", padding: 12 },
  secondary: { backgroundColor: colors.soft },
  actionText: { color: colors.canvas, fontFamily: fonts.semibold, fontSize: 16, textAlign: "center" },
});

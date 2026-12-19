import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts, shadow } from "../theme";
import { toastDuration, type ToastKind } from "./toast-logic";

export type ToastOptions = { message: string; kind?: ToastKind };
type ToastContextValue = { showToast: (toast: ToastOptions) => void; dismissToast: () => void };
const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastOptions | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const dismissToast = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setToast(null);
  }, []);
  const showToast = useCallback((next: ToastOptions) => {
    if (timer.current) clearTimeout(timer.current);
    setToast(next);
    timer.current = setTimeout(() => { timer.current = null; setToast(null); }, toastDuration(next.kind ?? "info"));
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      {toast && <View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.toast, shadow, { bottom: insets.bottom + 72, backgroundColor: toast.kind === "error" ? colors.danger : toast.kind === "success" ? colors.success : colors.ink }]}><Text style={styles.text}>{toast.message}</Text></View>}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within ToastProvider");
  return context;
}

const styles = StyleSheet.create({
  toast: { position: "absolute", left: 16, right: 16, borderRadius: 16, padding: 16 },
  text: { color: colors.canvas, fontFamily: fonts.semibold, fontSize: 14 },
});

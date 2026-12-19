import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useNetwork } from "../network";
import { colors, fonts } from "./theme";

export function OfflineBanner() {
  const { online } = useNetwork();
  const wasOffline = useRef(false);
  const [reconnected, setReconnected] = useState(false);

  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      setReconnected(false);
      return;
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    setReconnected(true);
    const timer = setTimeout(() => setReconnected(false), 2000);
    return () => clearTimeout(timer);
  }, [online]);

  if (online && !reconnected) return null;
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      <Text style={styles.text}>{online ? "Back online" : "You're offline. Showing saved info."}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: colors.ink, paddingHorizontal: 16, paddingVertical: 8 },
  text: { color: colors.canvas, fontFamily: fonts.semibold, fontSize: 13, textAlign: "center" },
});

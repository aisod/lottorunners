import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Pressable, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import type { WebViewNavigation } from "react-native-webview";

// The package types WebView as `WebView<P = undefined>` with props `WebViewProps & P`, which is
// `never` under strict null checks. Pinning P to `object` gives the real props back.
const AppWebView = WebView<object>;
type AppWebView = WebView<object>;

import { getWebAppUrl } from "./src/dev-url";

type Extra = { gitBranch?: string; gitSha?: string };

function readWebAppUrl(): string | null {
  return getWebAppUrl(Constants.expoConfig?.hostUri, process.env.EXPO_PUBLIC_WEB_PORT);
}

export default function App() {
  const extra = (Constants.expoConfig?.extra ?? {}) as Extra;
  const gitBranch = extra.gitBranch ?? "unknown";
  const gitSha = extra.gitSha ?? "unknown";

  const [url, setUrl] = useState<string | null>(readWebAppUrl);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const webViewRef = useRef<AppWebView>(null);
  const canGoBackRef = useRef(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canGoBackRef.current && webViewRef.current) {
        webViewRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  const onNavigationStateChange = useCallback((nav: WebViewNavigation) => {
    canGoBackRef.current = nav.canGoBack;
  }, []);

  const retry = useCallback(() => {
    canGoBackRef.current = false;
    setLoadError(null);
    setUrl(readWebAppUrl());
    // Remount the WebView so it starts a fresh load of the URL.
    setReloadKey((k) => k + 1);
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={["top", "bottom", "left", "right"]}>
        <StatusBar style="dark" />
        <View style={styles.banner}>
          <Text style={styles.bannerText} numberOfLines={1}>
            {gitBranch} @ {gitSha}
          </Text>
          <Text style={styles.bannerUrl} numberOfLines={1}>
            {url ?? "no web app URL"}
          </Text>
        </View>

        {url === null || loadError !== null ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorTitle}>Could not load the Lotto Runners web app</Text>
            <Text style={styles.errorText}>
              Tried: {url ?? "(no URL: Expo did not report the laptop's address)"}
            </Text>
            {loadError ? <Text style={styles.errorText}>Error: {loadError}</Text> : null}
            <Text style={styles.errorText}>
              Is `bun run mobile` running on your laptop and is your phone on the same Wi-Fi?
            </Text>
            <Pressable
              style={({ pressed }) => [styles.retryButton, pressed && styles.retryPressed]}
              onPress={retry}
              accessibilityRole="button"
            >
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <AppWebView
            key={reloadKey}
            ref={webViewRef}
            source={{ uri: url }}
            style={styles.webview}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            allowFileAccess
            originWhitelist={["*"]}
            mixedContentMode="always"
            pullToRefreshEnabled
            setSupportMultipleWindows={false}
            onNavigationStateChange={onNavigationStateChange}
            onError={(e) => {
              const { description, code } = e.nativeEvent;
              setLoadError(`${description || "network error"} (code ${code})`);
            }}
            onHttpError={(e) => {
              // On Android this only fires for the main frame.
              const { statusCode, description } = e.nativeEvent;
              setLoadError(`HTTP ${statusCode}${description ? ` ${description}` : ""}`);
            }}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#fff",
  },
  banner: {
    height: 20,
    paddingHorizontal: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#222",
  },
  bannerText: {
    fontSize: 10,
    color: "#fff",
    fontWeight: "600",
    flexShrink: 1,
  },
  bannerUrl: {
    fontSize: 10,
    color: "#bbb",
    flexShrink: 1,
  },
  webview: {
    flex: 1,
  },
  errorBox: {
    flex: 1,
    padding: 24,
    justifyContent: "center",
    gap: 12,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  errorText: {
    fontSize: 14,
    color: "#333",
  },
  retryButton: {
    marginTop: 8,
    alignSelf: "flex-start",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 6,
    backgroundColor: "#222",
  },
  retryPressed: {
    opacity: 0.7,
  },
  retryText: {
    color: "#fff",
    fontWeight: "600",
  },
});

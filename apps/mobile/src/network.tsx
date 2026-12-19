import NetInfo from "@react-native-community/netinfo";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export function isOnline(connected: boolean | null, reachable: boolean | null): boolean {
  return connected === true && reachable !== false;
}

const NetworkContext = createContext({ online: true });

export function NetworkProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = NetInfo.addEventListener((state) => {
      if (timer) clearTimeout(timer);
      const next = isOnline(state.isConnected, state.isInternetReachable);
      timer = setTimeout(() => setOnline(next), 1500);
    });
    return () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, []);
  return <NetworkContext.Provider value={{ online }}>{children}</NetworkContext.Provider>;
}

export function useNetwork(): { online: boolean } {
  return useContext(NetworkContext);
}

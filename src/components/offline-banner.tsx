import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-[max(0.5rem,env(safe-area-inset-top,0px))] z-[2000] flex justify-center px-4"
    >
      <p className="max-w-md rounded-full bg-destructive px-4 py-1.5 text-center text-xs font-semibold text-destructive-foreground shadow-md">
        You're offline. Some things won't work until your connection is back.
      </p>
    </div>
  );
}

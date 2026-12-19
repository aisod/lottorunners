export function isOnline(connected: boolean | null, reachable: boolean | null): boolean {
  return connected === true && reachable !== false;
}

export function offlineActionMessage(online: boolean): string {
  return online ? "" : "You're offline. Try again when connected.";
}

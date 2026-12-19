export function isOnline(connected: boolean | null, reachable: boolean | null): boolean {
  return connected === true && reachable !== false;
}

/**
 * True only when the auth server says the signed-in account no longer exists. A flaky network,
 * a server fault, an expired token or an unrelated permission error must never sign anyone out.
 */
export function isAccountGone(error: { status?: number; code?: string; message?: string } | null) {
  if (!error || error.status !== 403) return false;
  return (
    error.code === "user_not_found" ||
    /user from sub claim in jwt does not exist/i.test(error.message ?? "")
  );
}

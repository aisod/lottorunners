import { describe, expect, it } from "vitest";
import { isAccountGone } from "../../apps/mobile/src/session-ended";

describe("recognising an account that was removed on the server", () => {
  it("is true for the auth server's user_not_found response", () => {
    expect(isAccountGone({ status: 403, code: "user_not_found", message: "x" })).toBe(true);
    expect(
      isAccountGone({ status: 403, message: "User from sub claim in JWT does not exist" }),
    ).toBe(true);
  });

  it("is false for a missing network, a server fault or an expired token", () => {
    expect(isAccountGone(null)).toBe(false);
    expect(isAccountGone({ status: 0, message: "Network request failed" })).toBe(false);
    expect(isAccountGone({ status: 500, message: "Internal error" })).toBe(false);
    expect(isAccountGone({ status: 401, code: "bad_jwt", message: "invalid JWT" })).toBe(false);
  });

  it("is false for a different 403 so a permission error never signs anyone out", () => {
    expect(isAccountGone({ status: 403, code: "not_admin", message: "forbidden" })).toBe(false);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock("../../apps/mobile/node_modules/expo-secure-store", () => ({
  getItemAsync: store.get, setItemAsync: store.set, WHEN_UNLOCKED_THIS_DEVICE_ONLY: 7,
}));
import { readProfileCache, writeProfileCache } from "../../apps/mobile/src/profile-cache";

describe("profile cache", () => {
  beforeEach(() => { vi.resetAllMocks(); });
  it("stores only the allowed fields and restores the matching user", async () => {
    await writeProfileCache({ profileId: "u1", roles: ["runner"], activeRole: "runner", displayName: "Sam", token: "ignored" } as never);
    const [key, value, options] = store.set.mock.calls[0];
    expect(JSON.parse(value)).toEqual({ profileId: "u1", roles: ["runner"], activeRole: "runner", displayName: "Sam" });
    expect(options).toEqual({ keychainAccessible: 7 });
    store.get.mockResolvedValue(value);
    expect(await readProfileCache("u1")).toEqual(JSON.parse(value));
    expect(await readProfileCache("other")).toBeNull();
    expect(store.get).toHaveBeenCalledWith(key);
  });
  it("ignores corrupt, invalid and inaccessible cache entries", async () => {
    store.get.mockResolvedValueOnce("{").mockResolvedValueOnce(JSON.stringify({ profileId: "u1", roles: ["runner"], activeRole: "admin", displayName: null })).mockRejectedValueOnce(Error("unavailable"));
    expect(await readProfileCache("u1")).toBeNull();
    expect(await readProfileCache("u1")).toBeNull();
    expect(await readProfileCache("u1")).toBeNull();
  });
});

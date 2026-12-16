import { expect, it, vi } from "vitest";
import {
  localRemovalUrl,
  removeClaimedAccount,
} from "../../src/lib/account-removal-adapter.server";

const claim = { id: "request", user_id: "synthetic-user", claim_id: "lease", step: 2 as const };

function fake() {
  const photos = [{ bucket: "booking-chat-photos", name: "thread/user/photo.jpg" }];
  const state = { photos, sessions: 1, auth: true };
  const transport = {
    listStorage: vi.fn(async () => state.photos),
    removeStorage: vi.fn(async () => {
      state.photos = [];
    }),
    revokeSessions: vi.fn(async () => {
      state.sessions = 0;
    }),
    deleteUser: vi.fn(async () => {
      state.auth = false;
    }),
    verify: vi.fn(async () => !state.photos.length && !state.sessions && !state.auth),
    advance: vi.fn(async () => true),
    fail: vi.fn(async () => true),
  };
  return { transport, state };
}

it("advances a valid lease only after independent verification", async () => {
  const { transport, state } = fake();
  await expect(removeClaimedAccount(claim, transport)).resolves.toBe(true);
  expect(state).toEqual({ photos: [], sessions: 0, auth: false });
  expect(transport.verify).toHaveBeenCalledWith(claim);
  expect(transport.verify.mock.invocationCallOrder[0]).toBeLessThan(
    transport.advance.mock.invocationCallOrder[0],
  );
});

it("records partial failure and retries the remaining work safely", async () => {
  const { transport, state } = fake();
  transport.deleteUser.mockRejectedValueOnce(new Error("private provider response"));
  await expect(removeClaimedAccount(claim, transport)).rejects.toThrow(/Account removal/);
  expect(state).toEqual({ photos: [], sessions: 0, auth: true });
  expect(transport.fail).toHaveBeenCalledWith(claim, "Account removal failed.");
  expect(transport.advance).not.toHaveBeenCalled();
  await expect(removeClaimedAccount({ ...claim, claim_id: "retry" }, transport)).resolves.toBe(
    true,
  );
  expect(transport.removeStorage).toHaveBeenCalledTimes(1);
});

it("keeps the case retryable when verification finds a mismatch", async () => {
  const { transport } = fake();
  transport.verify.mockResolvedValueOnce(false);
  await expect(removeClaimedAccount(claim, transport)).rejects.toThrow(/verification/);
  expect(transport.fail).toHaveBeenCalledWith(claim, "Account removal verification failed.");
  expect(transport.advance).not.toHaveBeenCalled();
});

it("limits the synthetic adapter to a loopback HTTP origin", () => {
  expect(localRemovalUrl("http://127.0.0.1:54401").hostname).toBe("127.0.0.1");
  for (const url of ["https://example.test", "http://localhost.example.test", "file://localhost"]) {
    expect(() => localRemovalUrl(url)).toThrow(/loopback/);
  }
});

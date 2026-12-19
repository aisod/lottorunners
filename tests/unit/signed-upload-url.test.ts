import { beforeEach, describe, expect, it, vi } from "vitest";

const { createSignedUrl, getClient } = vi.hoisted(() => ({
  createSignedUrl: vi.fn(),
  getClient: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({ getSupabaseClient: getClient }));
import { signedUploadUrl } from "@/lib/supabase/storage";

describe("signedUploadUrl", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getClient.mockReturnValue({ storage: { from: () => ({ createSignedUrl }) } });
    createSignedUrl.mockResolvedValue({ data: { signedUrl: "fresh" }, error: null });
  });
  it("signs legacy public and expired signed uploads", async () => {
    expect(await signedUploadUrl("https://example.test/storage/v1/object/public/uploads/user/a%20b.jpg")).toBe("fresh");
    expect(await signedUploadUrl("https://example.test/storage/v1/object/sign/uploads/user/a%20b.jpg?token=old")).toBe("fresh");
    expect(createSignedUrl).toHaveBeenCalledWith("user/a b.jpg", 3600);
  });
  it("preserves other URLs and fails closed on signing errors", async () => {
    expect(await signedUploadUrl("data:image/png;base64,abc")).toBe("data:image/png;base64,abc");
    createSignedUrl.mockResolvedValue({ data: null, error: { message: "denied" } });
    expect(await signedUploadUrl("https://example.test/storage/v1/object/public/uploads/u/a")).toBe("");
  });
});

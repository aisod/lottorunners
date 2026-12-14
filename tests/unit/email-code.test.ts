import { readFileSync } from "node:fs";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import { getAuthSession } from "@/lib/auth-session";
import { pendingChallenge, sendEmailCode, verifyEmailCode } from "@/lib/auth/email-code";
import {
  refreshAuthSessionFromProfile,
  registerUser,
  requestPasswordReset,
} from "@/lib/auth-users";
import { CustomerVerifyPage } from "@/routes/auth.verify";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => () => ({}),
  useNavigate: () => navigate,
  Link: () => null,
}));
const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  verifyOtp: vi.fn(),
  resend: vi.fn(),
  signInWithOtp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  getSession: vi.fn(),
}));
const profile = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => true,
  getAppPublicOrigin: () => "http://localhost:8080",
}));
vi.mock("@/lib/supabase/client", () => ({
  getSupabaseClient: () => ({
    auth,
    rpc: async () => ({ data: false }),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: profile }) }) }),
  }),
}));

const email = "signup@example.test";
const user = { id: "test-user", email };
beforeEach(() => {
  vi.resetAllMocks();
  profile.mockResolvedValue({ data: null });
  auth.signUp.mockResolvedValue({ data: { user, session: null } });
});

function signup() {
  const input = "x".repeat(8);
  return registerUser({
    email: " Signup@example.test ",
    password: input,
    confirmPassword: input,
    phone: "0811234567",
    wantRunner: false,
    wantBusiness: true,
  });
}

it("waits for confirmation before creating a local session or role", async () => {
  expect(await signup()).toEqual({ ok: true, homePath: "/customer/verify" });
  expect(getAuthSession()).toBeNull();
  expect(localStorage.getItem("lr-users-v1")).toBeNull();
  expect(pendingChallenge()).toMatchObject({ email, purpose: "signup" });
  expect(auth.signUp).toHaveBeenCalledWith(
    expect.objectContaining({
      options: expect.objectContaining({
        emailRedirectTo: "http://localhost:8080/customer/verify",
      }),
    }),
  );
});

const code = "0".repeat(6);
const session = { user };

it("resends signup mail and requires a valid six-digit code plus a matching session", async () => {
  await signup();
  auth.resend.mockResolvedValue({ error: null });
  await sendEmailCode(email, "signup");
  expect(auth.resend).toHaveBeenCalledWith(expect.objectContaining({ email, type: "signup" }));
  await expect(verifyEmailCode("12345")).rejects.toThrow("six-digit");
  expect(auth.verifyOtp).not.toHaveBeenCalled();
  auth.verifyOtp
    .mockResolvedValueOnce({ error: { message: "expired" } })
    .mockResolvedValueOnce({ data: { session: null } })
    .mockResolvedValueOnce({ data: { session: { user: { email: "other@example.test" } } } });
  for (let attempt = 0; attempt < 3; attempt++) {
    await expect(verifyEmailCode(code)).rejects.toThrow("invalid or expired");
    expect(getAuthSession()).toBeNull();
    expect(pendingChallenge()?.email).toBe(email);
  }
});

it("loads the authenticated profile role after confirmation", async () => {
  await signup();
  auth.verifyOtp.mockResolvedValue({ data: { session } });
  auth.getSession.mockResolvedValue({ data: { session } });
  profile.mockResolvedValue({ data: { ...user, roles: ["customer"], primary_role: "customer" } });
  expect(await verifyEmailCode(code)).toBe("signup");
  expect(auth.verifyOtp).toHaveBeenCalledWith({ email, token: code, type: "email" });
  expect(pendingChallenge()).toBeNull();
  expect(await refreshAuthSessionFromProfile(true)).toBe(true);
  expect(getAuthSession()).toMatchObject({ email, activeRole: "customer" });
});

it("uses sign-in mail for an existing account only and surfaces resend failure", async () => {
  auth.signInWithOtp.mockResolvedValueOnce({}).mockResolvedValueOnce({ error: { status: 429 } });
  await sendEmailCode(email, "magiclink");
  expect(auth.signInWithOtp).toHaveBeenCalledWith({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: "http://localhost:8080/customer/verify" },
  });
  const first = pendingChallenge();
  await expect(sendEmailCode(email, "magiclink")).rejects.toThrow("Could not send");
  expect(pendingChallenge()).toEqual(first);
  auth.verifyOtp.mockResolvedValue({ data: { session } });
  expect(await verifyEmailCode(code)).toBe("magiclink");
});

it("retains the recovery link and verifies recovery codes without creating a local role", async () => {
  auth.resetPasswordForEmail.mockResolvedValue({});
  auth.verifyOtp.mockResolvedValue({ data: { session } });
  expect(await requestPasswordReset(email)).toEqual({ ok: true, homePath: "/customer/verify" });
  expect(auth.resetPasswordForEmail).toHaveBeenCalledWith(email, {
    redirectTo: "http://localhost:8080/customer/reset-password",
  });
  expect(await verifyEmailCode(code)).toBe("recovery");
  expect(auth.verifyOtp).toHaveBeenCalledWith({ email, token: code, type: "recovery" });
  expect(getAuthSession()).toBeNull();
  await expect(verifyEmailCode(code)).rejects.toThrow("Request a new code");
});

it("keeps resend disabled until the countdown ends and clears the field on resend", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const view = document.createElement("div");
  const root = createRoot(view);
  try {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    auth.resend.mockResolvedValue({});
    await signup();
    await act(() => root.render(createElement(CustomerVerifyPage)));
    const [verify, resend] = view.querySelectorAll("button");
    const input = view.querySelector("input")!;
    expect(view.textContent).toContain(email);
    expect(resend.disabled).toBe(true);
    expect(verify.disabled).toBe(true);
    await act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
        input,
        "000 000",
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(verify.disabled).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(resend.disabled).toBe(false);
    await act(() => resend.click());
    expect(auth.resend).toHaveBeenCalledOnce();
    expect(input.value).toBe("");
    expect(resend.disabled).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  } finally {
    await act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it("wires all three local email templates with a six-digit code and link", () => {
  const config = readFileSync("supabase/config.toml", "utf8");
  expect(config).toContain("otp_length = 6");
  for (const name of ["confirmation", "magic_link", "recovery"]) {
    const file = `supabase/templates/${name}.html`;
    const template = readFileSync(file, "utf8");
    expect(config).toContain(`[auth.email.template.${name}]`);
    expect(config).toContain(`content_path = "./${file}"`);
    expect(template).toContain("{{ .Token }}");
    expect(template).toContain('href="{{ .ConfirmationURL }}"');
  }
});

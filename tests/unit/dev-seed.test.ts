import { beforeEach, describe, expect, it } from "vitest";
import { DEV_SEED_USERS, seedLocalDevUsers } from "@/lib/dev-seed";

const USERS_KEY = "lr-users-v1";

function storedEmails(): string[] {
  return JSON.parse(window.localStorage.getItem(USERS_KEY) ?? "[]").map(
    (user: { email: string }) => user.email,
  );
}

describe("seedLocalDevUsers", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("adds every seed account to an empty browser", () => {
    expect(seedLocalDevUsers(window.localStorage)).toBe(DEV_SEED_USERS.length);
    expect(storedEmails()).toEqual(DEV_SEED_USERS.map((user) => user.email));
  });

  it("covers customer, approved runner, onboarding runner, business and admin", () => {
    const byEmail = new Map(DEV_SEED_USERS.map((user) => [user.email, user]));
    expect(byEmail.get("runner@lr.test")?.runnerStatus).toBe("approved");
    expect(byEmail.get("newrunner@lr.test")?.runnerStatus).toBe("in_progress");
    expect(byEmail.get("business@lr.test")?.roles).toContain("business");
    expect(byEmail.get("admin@lr.test")?.roles).toContain("admin");
    expect(byEmail.get("customer@lr.test")?.roles).toEqual(["customer"]);
  });

  it("is safe to run on every load and keeps existing accounts", () => {
    const mine = { email: "me@example.com", password: "x", roles: ["customer"] };
    window.localStorage.setItem(USERS_KEY, JSON.stringify([mine]));

    seedLocalDevUsers(window.localStorage);
    expect(seedLocalDevUsers(window.localStorage)).toBe(0);

    const emails = storedEmails();
    expect(emails[0]).toBe("me@example.com");
    expect(emails).toHaveLength(DEV_SEED_USERS.length + 1);
  });

  it("does not overwrite an edited seed account", () => {
    const edited = { ...DEV_SEED_USERS[0], displayName: "Renamed in UI" };
    window.localStorage.setItem(USERS_KEY, JSON.stringify([edited]));

    seedLocalDevUsers(window.localStorage);

    const stored = JSON.parse(window.localStorage.getItem(USERS_KEY) ?? "[]");
    expect(stored[0].displayName).toBe("Renamed in UI");
  });

  it("recovers from corrupt stored data", () => {
    window.localStorage.setItem(USERS_KEY, "{not json");
    expect(seedLocalDevUsers(window.localStorage)).toBe(DEV_SEED_USERS.length);
  });
});

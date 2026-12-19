import { describe, expect, it } from "vitest";
import { validateSignup } from "../../apps/mobile/src/signup-form";

describe("sign-up validation", () => {
  it("reports all invalid fields together", () => {
    expect(Object.keys(validateSignup({ role: "customer", name: "", email: "", phone: "", password: "", confirm: "" }))).toEqual(["name", "email", "phone", "password", "confirm"]);
  });
  it("accepts a valid signup", () => {
    expect(validateSignup({ role: "customer", name: "Test Person", email: "test@example.org", phone: "0811234567", password: "password", confirm: "password" })).toEqual({});
  });
});

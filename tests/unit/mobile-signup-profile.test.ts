import { expect, it } from "vitest";
import { signupProfile } from "../../apps/mobile/src/signup-profile";

it("requires a name and carries it into the account profile metadata", () => {
  expect(() => signupProfile("  ", "+264810000000", "customer")).toThrow("Enter your name");
  expect(signupProfile("  Nandi  ", "+264810000000", "customer")).toEqual({
    display_name: "Nandi",
    phone: "+264810000000",
    roles: "customer",
    primary_role: "customer",
  });
  expect(signupProfile(" Test Company ", "+264810000000", "business")).toMatchObject({
    display_name: "Test Company",
    roles: "customer,business",
    primary_role: "business",
  });
});

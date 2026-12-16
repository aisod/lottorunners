import { describe, expect, it, vi } from "vitest";
import { openRoleTab, roleTabs } from "../../apps/mobile/src/role-tabs";

describe("tabs on pushed runner and business screens", () => {
  it("uses the same destinations and role-specific labels as the main tabs", () => {
    expect(roleTabs("runner").map(({ label, href }) => [label, href])).toEqual([
      ["Dashboard", "/"],
      ["Activity", "/activity"],
      ["Earnings", "/wallet"],
      ["Profile", "/profile"],
    ]);
    expect(roleTabs("business")[2].label).toBe("Invoices");
  });

  it("dismisses the pushed stack when navigating to a tab", () => {
    const dismissTo = vi.fn();
    openRoleTab({ dismissTo }, "/wallet");
    expect(dismissTo).toHaveBeenCalledWith("/wallet");
  });
});

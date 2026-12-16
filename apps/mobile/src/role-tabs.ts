export type RoleTabHref = "/" | "/activity" | "/wallet" | "/profile";

export function roleTabs(role: "runner" | "business") {
  return [
    { label: "Dashboard", href: "/", icon: "home" },
    { label: "Activity", href: "/activity", icon: "list" },
    { label: role === "runner" ? "Earnings" : "Invoices", href: "/wallet", icon: "wallet" },
    { label: "Profile", href: "/profile", icon: "person" },
  ] as const;
}

export function openRoleTab(router: { dismissTo: (href: RoleTabHref) => void }, href: RoleTabHref) {
  router.dismissTo(href);
}

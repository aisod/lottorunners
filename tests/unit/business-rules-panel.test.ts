import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PolicyEditorState, PolicyRegistryEntry } from "@/lib/platform-policy";

const remote = vi.hoisted(() => ({
  fetchEffectivePolicy: vi.fn(),
  fetchPolicyVersion: vi.fn(),
  loadPolicyEditor: vi.fn(),
  publishPolicy: vi.fn(),
  savePolicyDraft: vi.fn(),
}));
const refreshPricing = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/platform-pricing", () => ({ hydratePlatformPricing: refreshPricing }));
vi.mock("@/lib/supabase/platform-policy-remote", () => remote);
vi.mock("@/components/portal-primitives", () => ({
  PortalSection: (props: { title: string; description?: string; children?: unknown }) =>
    createElement(
      "section",
      null,
      createElement("h3", null, props.title),
      props.description,
      props.children as never,
    ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const entry = (
  key: string,
  label: string,
  value_type: PolicyRegistryEntry["value_type"],
  default_value: PolicyRegistryEntry["default_value"],
  minimum: number | null,
  maximum: number | null,
  unit: string | null,
): PolicyRegistryEntry => ({
  key,
  group_name: "money",
  label,
  value_type,
  default_value,
  minimum,
  maximum,
  unit,
  snapshot_at: "quote",
});
const registry = [
  entry("commissionBps", "Company commission", "integer", 3333, 0, 10000, "basis points"),
  entry("fullPaymentEnabled", "Full payment enabled", "boolean", true, null, null, null),
  entry("splitPaymentEnabled", "Split payment enabled", "boolean", true, null, null, null),
];
const liveValues = { commissionBps: 3333, fullPaymentEnabled: true, splitPaymentEnabled: true };
const editorState = (draft: PolicyEditorState["draft"] = null): PolicyEditorState => ({
  current: {
    id: "v2",
    version: 2,
    schemaVersion: 1,
    values: liveValues,
    effectiveAt: "2026-12-16T08:00:00Z",
    editorId: null,
  },
  draft,
  registry,
  versions: [
    { version: 2, effective_at: "2026-12-16T08:00:00Z", reason: "Second" },
    { version: 1, effective_at: "2026-12-15T08:00:00Z", reason: "Initial business rules" },
  ],
});

let container: HTMLDivElement;
let root: Root;

async function render() {
  const { BusinessRulesPanel } = await import("@/components/business-rules-panel");
  await act(async () => {
    root.render(createElement(BusinessRulesPanel));
  });
}
const button = (label: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === label) as
    | HTMLButtonElement
    | undefined;
const commissionInput = () => container.querySelector<HTMLInputElement>("#rule-commissionBps")!;

async function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function click(el: HTMLElement) {
  await act(async () => {
    el.click();
  });
}

beforeEach(() => {
  for (const fn of Object.values(remote)) fn.mockReset();
  refreshPricing.mockClear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("BusinessRulesPanel", () => {
  it("shows only the live values to an account without the capability", async () => {
    remote.loadPolicyEditor.mockResolvedValue({ ok: false, kind: "denied", error: "denied" });
    remote.fetchEffectivePolicy.mockResolvedValue({
      ok: true,
      data: {
        id: "v2",
        version: 2,
        schemaVersion: 1,
        values: liveValues,
        effectiveAt: "2026-12-16T08:00:00Z",
      },
    });
    await render();
    expect(container.textContent).toContain("Only a Super Admin can change these");
    expect(container.textContent).toContain("commissionBps");
    expect(button("Publish changes")).toBeUndefined();
    expect(container.querySelector("input")).toBeNull();
  });

  it("needs a change and a reason before publishing, then sends the expected version", async () => {
    remote.loadPolicyEditor.mockResolvedValue({ ok: true, data: editorState() });
    remote.publishPolicy.mockResolvedValue({ ok: true, data: { version: 3 } });
    await render();
    expect(button("Publish changes")!.disabled).toBe(true);

    await type(commissionInput(), "2800");
    expect(container.textContent).toContain("Company commission: 3333 → 2800");
    expect(button("Publish changes")!.disabled).toBe(true);

    await type(container.querySelector("textarea")!, "Lower the commission");
    expect(button("Publish changes")!.disabled).toBe(false);
    await click(button("Publish changes")!);
    expect(remote.publishPolicy).toHaveBeenCalledWith(
      2,
      { ...liveValues, commissionBps: 2800 },
      "Lower the commission",
    );
    expect(refreshPricing).toHaveBeenCalledOnce();
    expect(container.textContent).toContain("Published version 3");
  });

  it("blocks publishing a value outside its range and explains why", async () => {
    remote.loadPolicyEditor.mockResolvedValue({ ok: true, data: editorState() });
    await render();
    await type(commissionInput(), "10001");
    await type(container.querySelector("textarea")!, "Too high");
    expect(container.textContent).toContain("Enter 0 to 10000.");
    expect(button("Publish changes")!.disabled).toBe(true);
    expect(button("Save draft")!.disabled).toBe(true);
  });

  it("shows a conflict with a reload action and keeps the edit", async () => {
    remote.loadPolicyEditor.mockResolvedValue({ ok: true, data: editorState() });
    remote.publishPolicy.mockResolvedValue({
      ok: false,
      kind: "conflict",
      error: "Someone else published a newer version. Reload to see it before publishing.",
    });
    await render();
    await type(commissionInput(), "2800");
    await type(container.querySelector("textarea")!, "Lower it");
    await click(button("Publish changes")!);
    expect(container.querySelector('[role="alert"]')!.textContent).toContain(
      "Someone else published",
    );
    expect(button("Reload latest")).toBeDefined();
    expect(commissionInput().value).toBe("2800");
  });

  it("loads a saved draft only when it is based on the live version", async () => {
    const draft = (baseVersion: number) => ({
      baseVersion,
      values: { ...liveValues, commissionBps: 2500 },
      savedAt: "2026-12-16T09:00:00Z",
    });
    remote.loadPolicyEditor.mockResolvedValue({ ok: true, data: editorState(draft(2)) });
    await render();
    expect(commissionInput().value).toBe("2500");

    await act(async () => root.unmount());
    root = createRoot(container);
    remote.loadPolicyEditor.mockResolvedValue({ ok: true, data: editorState(draft(1)) });
    await render();
    expect(commissionInput().value).toBe("3333");
    expect(container.textContent).toContain("older version");
  });

  it("saves a private draft against the live version without publishing", async () => {
    remote.loadPolicyEditor.mockResolvedValue({ ok: true, data: editorState() });
    remote.savePolicyDraft.mockResolvedValue({ ok: true, data: null });
    await render();
    await type(commissionInput(), "2900");
    await click(button("Save draft")!);
    expect(remote.savePolicyDraft).toHaveBeenCalledWith(2, { ...liveValues, commissionBps: 2900 });
    expect(container.textContent).toContain("Draft saved");
    expect(remote.publishPolicy).not.toHaveBeenCalled();
  });
});

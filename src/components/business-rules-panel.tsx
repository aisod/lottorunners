import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { hydratePlatformPricing } from "@/lib/platform-pricing";
import { PortalSection } from "@/components/portal-primitives";
import {
  diffPolicy,
  groupRegistry,
  registryDefaults,
  validatePolicy,
  type PolicyEditorState,
  type PolicyRegistryEntry,
  type PolicyValue,
  type PolicyValues,
  type PolicyVersion,
} from "@/lib/platform-policy";
import {
  fetchEffectivePolicy,
  fetchPolicyVersion,
  loadPolicyEditor,
  publishPolicy,
  savePolicyDraft,
} from "@/lib/supabase/platform-policy-remote";

type Notice = { kind: "ok" | "error" | "conflict"; text: string };

function formatValue(value: PolicyValue | undefined): string {
  if (typeof value === "boolean") return value ? "On" : "Off";
  return value === undefined || value === "" ? "empty" : String(value);
}

export function BusinessRulesPanel() {
  const [editor, setEditor] = useState<PolicyEditorState | null>(null);
  const [readOnly, setReadOnly] = useState<PolicyVersion | null>(null);
  const [values, setValues] = useState<PolicyValues>({});
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await loadPolicyEditor();
    if (result.ok) {
      setEditor(result.data);
      setReadOnly(null);
      const draft = result.data.draft;
      // A draft is only useful while it is based on the version that is live now.
      setValues(
        draft && draft.baseVersion === result.data.current.version
          ? draft.values
          : result.data.current.values,
      );
      setNotice(
        draft && draft.baseVersion !== result.data.current.version
          ? {
              kind: "conflict",
              text: "Your saved draft was based on an older version, so it was not loaded.",
            }
          : null,
      );
    } else if (result.kind === "denied") {
      const effective = await fetchEffectivePolicy();
      setEditor(null);
      setReadOnly(effective.ok ? effective.data : null);
      setNotice(
        effective.ok
          ? null
          : { kind: "error", text: "Could not load the business rules. Try again." },
      );
    } else {
      setNotice({ kind: "error", text: result.error });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const registry = useMemo(() => editor?.registry ?? [], [editor]);
  const current = editor?.current;
  const errors = useMemo(() => validatePolicy(registry, values), [registry, values]);
  const changes = useMemo(
    () => (current ? diffPolicy(registry, current.values, values) : []),
    [registry, current, values],
  );
  const hasErrors = Object.keys(errors).length > 0;
  const setValue = (key: string, value: PolicyValue) =>
    setValues((previous) => ({ ...previous, [key]: value }));

  const saveDraft = async () => {
    if (!current || busy || hasErrors) return;
    setBusy(true);
    const result = await savePolicyDraft(current.version, values);
    setBusy(false);
    setNotice(
      result.ok
        ? { kind: "ok", text: "Draft saved. It is private and does not change live prices." }
        : { kind: result.kind === "conflict" ? "conflict" : "error", text: result.error },
    );
  };

  const publish = async () => {
    if (!current || busy || hasErrors || changes.length === 0 || !reason.trim()) return;
    setBusy(true);
    const result = await publishPolicy(current.version, values, reason.trim());
    setBusy(false);
    if (!result.ok) {
      setNotice({ kind: result.kind === "conflict" ? "conflict" : "error", text: result.error });
      return;
    }
    setReason("");
    await hydratePlatformPricing();
    await load();
    setNotice({
      kind: "ok",
      text: `Published version ${result.data.version}. Booking policy integration is still in progress.`,
    });
  };

  const restoreVersion = async (version: number) => {
    if (busy) return;
    setBusy(true);
    const result = await fetchPolicyVersion(version);
    setBusy(false);
    if (!result.ok || !result.data) {
      setNotice({ kind: "error", text: result.ok ? "Version not found." : result.error });
      return;
    }
    setValues(result.data.values);
    setReason(`Restore version ${version}`);
    setNotice({
      kind: "ok",
      text: `Version ${version} loaded below. Publish to make it a new version.`,
    });
  };

  if (loading) {
    return (
      <PortalSection title="Business rules" description="Loading the current rules…">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </PortalSection>
    );
  }

  if (!editor) {
    return (
      <PortalSection
        title="Business rules"
        description="Only a Super Admin can change these. Your account can view the live values."
      >
        {notice ? <NoticeBanner notice={notice} /> : null}
        {readOnly ? (
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div className="sm:col-span-2 text-muted-foreground">
              Version {readOnly.version}, live since{" "}
              {new Date(readOnly.effectiveAt).toLocaleString("en-NA")}
            </div>
            {Object.entries(readOnly.values).map(([key, value]) => (
              <div key={key} className="flex justify-between gap-3 border-b border-border/60 py-1">
                <dt className="text-muted-foreground">{key}</dt>
                <dd className="font-medium">{formatValue(value)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <Button type="button" variant="outline" onClick={() => void load()}>
            Try again
          </Button>
        )}
      </PortalSection>
    );
  }

  const defaults = registryDefaults(registry);
  return (
    <PortalSection
      title="Business rules"
      description={`Version ${editor.current.version}, live since ${new Date(
        editor.current.effectiveAt,
      ).toLocaleString("en-NA")}. Publishing affects new bookings only.`}
      bodyClassName="space-y-6"
    >
      {notice ? (
        <NoticeBanner notice={notice}>
          {notice.kind === "conflict" ? (
            <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
              Reload latest
            </Button>
          ) : null}
        </NoticeBanner>
      ) : null}

      {groupRegistry(registry).map((group) => (
        <fieldset key={group.group} className="space-y-3">
          <legend className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
            {group.label}
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {group.entries.map((entry) => (
              <RuleField
                key={entry.key}
                entry={entry}
                value={values[entry.key]}
                liveValue={editor.current.values[entry.key]}
                defaultValue={defaults[entry.key]}
                error={errors[entry.key]}
                disabled={busy}
                onChange={(value) => setValue(entry.key, value)}
              />
            ))}
          </div>
        </fieldset>
      ))}

      <div className="space-y-3 rounded-xl border border-border bg-secondary/20 p-4">
        <p className="text-sm font-semibold">
          {changes.length === 0
            ? "No changes from the live version."
            : `${changes.length} change${changes.length === 1 ? "" : "s"} to publish`}
        </p>
        {changes.length > 0 ? (
          <ul className="space-y-1 text-sm">
            {changes.map((change) => (
              <li key={change.key}>
                <span className="font-medium">{change.label}:</span> {formatValue(change.from)} →{" "}
                {formatValue(change.to)}
              </li>
            ))}
          </ul>
        ) : null}
        <label className="block space-y-1 text-sm font-medium">
          Reason for the change
          <Textarea
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Why are you publishing this?"
            disabled={busy}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void saveDraft()}
            disabled={busy || hasErrors}
          >
            Save draft
          </Button>
          <Button
            type="button"
            onClick={() => void publish()}
            disabled={busy || hasErrors || changes.length === 0 || !reason.trim()}
          >
            {busy ? "Working…" : "Publish changes"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setValues(defaults)} disabled={busy}>
            Restore defaults
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setValues(editor.current.values)}
            disabled={busy || changes.length === 0}
          >
            Discard edits
          </Button>
        </div>
      </div>

      <details className="rounded-xl border border-border p-4">
        <summary className="cursor-pointer text-sm font-semibold">Version history</summary>
        <ul className="mt-3 space-y-2 text-sm">
          {editor.versions.map((version) => (
            <li key={version.version} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <span className="font-medium">Version {version.version}</span> ·{" "}
                {new Date(version.effective_at).toLocaleDateString("en-NA")} · {version.reason}
              </span>
              {version.version !== editor.current.version ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void restoreVersion(version.version)}
                  disabled={busy}
                >
                  Load into editor
                </Button>
              ) : (
                <span className="text-muted-foreground">Live</span>
              )}
            </li>
          ))}
        </ul>
      </details>
    </PortalSection>
  );
}

function NoticeBanner({ notice, children }: { notice: Notice; children?: React.ReactNode }) {
  const tone =
    notice.kind === "ok"
      ? "border-primary/20 bg-primary/5 text-primary"
      : "border-destructive/30 bg-destructive/10 text-destructive";
  return (
    <div
      role={notice.kind === "ok" ? "status" : "alert"}
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${tone}`}
    >
      <span>{notice.text}</span>
      {children}
    </div>
  );
}

function RuleField({
  entry,
  value,
  liveValue,
  defaultValue,
  error,
  disabled,
  onChange,
}: {
  entry: PolicyRegistryEntry;
  value: PolicyValue | undefined;
  liveValue: PolicyValue | undefined;
  defaultValue: PolicyValue | undefined;
  error?: string;
  disabled: boolean;
  onChange: (value: PolicyValue) => void;
}) {
  const id = `rule-${entry.key}`;
  const range =
    entry.value_type === "boolean"
      ? null
      : `${entry.minimum} to ${entry.maximum}${entry.unit ? ` ${entry.unit}` : ""}`;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-semibold">
        {entry.label}
      </label>
      {entry.value_type === "boolean" ? (
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={value === true}
          disabled={disabled}
          onClick={() => onChange(value !== true)}
          className={`relative h-8 w-14 rounded-full transition-colors disabled:opacity-50 ${value === true ? "bg-primary" : "bg-muted"}`}
        >
          <span
            className={`absolute top-1 left-1 h-6 w-6 rounded-full bg-background shadow transition-transform ${value === true ? "translate-x-6" : ""}`}
          />
        </button>
      ) : (
        <Input
          id={id}
          type={entry.value_type === "integer" ? "number" : "text"}
          inputMode={entry.value_type === "integer" ? "numeric" : undefined}
          value={value === undefined || Number.isNaN(value) ? "" : String(value)}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-hint`}
          onChange={(event) =>
            onChange(
              entry.value_type === "integer"
                ? event.target.value === ""
                  ? Number.NaN
                  : Number(event.target.value)
                : event.target.value,
            )
          }
        />
      )}
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {range ? `Allowed: ${range}. ` : ""}Live: {formatValue(liveValue)}. Default:{" "}
        {formatValue(defaultValue)}.
      </p>
      {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}
    </div>
  );
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { getSupabaseClient } from "@/lib/supabase/client";

export const Route = createFileRoute("/delete-account")({
  ssr: false,
  head: () => ({ meta: [{ title: "Account deletion | Lotto Runners" }] }),
  component: AccountDeletion,
});

type Deletion = { id: string; status: string };

function AccountDeletion() {
  const [signedIn, setSignedIn] = useState(false);
  const [request, setRequest] = useState<Deletion | null>(null);
  const [ready, setReady] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const client = getSupabaseClient() as SupabaseClient | null;
    let active = true;
    void (async () => {
      const session = (await client?.auth.getSession())?.data.session;
      if (active) setSignedIn(Boolean(session));
      if (client && session) {
        const result = await client
          .from("account_deletion_requests")
          .select("id,status")
          .maybeSingle();
        if (!active) return;
        setRequest(result.data);
        if (result.error)
          setError("Could not read the status. You can safely submit your request again.");
      }
      if (active) setReady(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const client = getSupabaseClient() as SupabaseClient | null;
      const result = await client?.rpc("request_account_deletion", { p_confirm: true });
      if (result?.error || !result?.data?.[0]) throw Error("No request returned.");
      setRequest(result.data[0]);
    } catch {
      setError("Could not save your account deletion request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-lg space-y-5 px-5 py-12">
      <h1 className="text-3xl font-bold">Delete your Lotto Runners account</h1>
      <p>
        Request removal of your account and personal data. Operations may need to review open trips,
        payments or balances first. Required transaction records may be retained.
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!ready ? (
        <p role="status">Checking your session…</p>
      ) : !signedIn ? (
        <Button asChild>
          <Link to="/customer/signin" search={{}}>
            Sign in to request deletion
          </Link>
        </Button>
      ) : request ? (
        <div role="status" className="space-y-2 rounded-xl border p-4">
          <p>
            {request.status === "review"
              ? "Operations is reviewing open activity."
              : "Your deletion request was received."}
          </p>
          <p className="break-all">Reference {request.id}</p>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (checked && !busy) void submit();
          }}
        >
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={checked}
              onChange={(event) => setChecked(event.target.checked)}
            />
            I confirm that I want to delete this account.
          </label>
          <Button type="submit" variant="destructive" disabled={!checked || busy}>
            Request account deletion
          </Button>
        </form>
      )}
    </main>
  );
}

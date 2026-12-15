import { useState } from "react";
import { Button } from "@/components/ui/button";
import { getSupabaseClient } from "@/lib/supabase/client";

export function BillingDownload({
  kind,
  reference,
}: {
  kind: "receipt" | "invoice";
  reference: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setBusy(true);
    setError("");
    try {
      const session = (await getSupabaseClient()?.auth.getSession())?.data.session;
      if (!session) throw Error("Sign in to download this PDF.");
      const response = await fetch(
        "/api/billing-document?" + new URLSearchParams({ kind, ref: reference }),
        {
          method: "POST",
          headers: { Authorization: "Bearer " + session.access_token },
          redirect: "error",
        },
      );
      if (response.status === 404)
        throw Error("A verified document is unavailable for this entry.");
      if (!response.ok) throw Error("Could not download the PDF.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = kind + "-" + reference + ".pdf";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not download the PDF.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={() => void download()}
      >
        {busy ? "Preparing…" : "Download " + kind + " PDF"}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}

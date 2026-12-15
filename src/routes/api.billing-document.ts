import type { SupabaseClient } from "@supabase/supabase-js";
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { apiError, requireApiUser } from "@/lib/api-user.server";
import { renderBillingPdf, type BillingSnapshot } from "@/lib/billing-pdf";

export const Route = createFileRoute("/api/billing-document")({
  server: { handlers: { POST: ({ request }) => download(request) } },
});

async function download(request: Request) {
  const user = await requireApiUser(request);
  if (user instanceof Response) return user;
  const params = new URL(request.url).searchParams;
  const kind = params.get("kind");
  const ref = params.get("ref");
  if (
    (kind !== "receipt" && kind !== "invoice") ||
    !ref ||
    ref.length > 100 ||
    !/^[a-zA-Z0-9-]+$/.test(ref)
  ) {
    return apiError(400, "Invalid document request.");
  }
  const client = supabaseAdmin as unknown as SupabaseClient;
  const { data, error } = await client.rpc("issue_billing_document", {
    p_user: user,
    p_kind: kind,
    p_ref: ref,
  });
  if (error) return apiError(503, "Could not prepare the document.");
  const snapshot = data as BillingSnapshot | null;
  if (!snapshot?.id) return apiError(404, "Document unavailable.");
  return new Response(renderBillingPdf(snapshot), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="' + snapshot.kind + "-" + snapshot.id + '.pdf"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

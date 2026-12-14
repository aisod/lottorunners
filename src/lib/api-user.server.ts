import { createClient } from "@supabase/supabase-js";

export function apiError(status: number, error: string) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

/** HTTP equivalent of requireSupabaseAuth for Start server routes. */
export async function requireApiUser(request: Request): Promise<string | Response> {
  const bearer = /^Bearer ([^\s]+)$/.exec(request.headers.get("authorization") ?? "");
  if (!bearer) return apiError(401, "Unauthorized");

  const url = process.env.SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL;
  const publishable =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !publishable) return apiError(503, "Authentication unavailable");

  try {
    const client = createClient(url, publishable, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await client.auth.getClaims(bearer[1]);
    const id = data?.claims.sub;
    if (!error && typeof id === "string" && id && !data?.claims.is_anonymous) return id;
  } catch {
    // Do not echo auth errors or credentials.
  }
  return apiError(401, "Unauthorized");
}

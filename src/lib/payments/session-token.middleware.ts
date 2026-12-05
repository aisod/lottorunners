import { createMiddleware } from "@tanstack/react-start";
import { getSupabaseClient } from "@/lib/supabase/client";

/**
 * Client half of server-function auth: reads the signed-in user's access token from the app's
 * Supabase client and sends it as `Authorization: Bearer ...`. Put it before
 * `requireSupabaseAuth` (which verifies the token on the server) in a server function's
 * middleware list. The app has no global `src/start.ts`, so it is attached per function.
 */
export const attachSessionToken = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    const supabase = getSupabaseClient();
    const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : null;
    return next({
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  },
);

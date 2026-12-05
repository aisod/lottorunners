import { describe, expect, it } from "vitest";
import { Route as AdminRoute } from "@/routes/admin";
import { Route as BusinessRoute } from "@/routes/business";
import { Route as CustomerRoute } from "@/routes/customer";
import { Route as RunnerRoute } from "@/routes/runner";

/**
 * The auth guards in these routes read browser storage, so they skip on the server.
 * If the server still rendered the page, protected screens would flash before the client
 * guard redirected. `ssr: false` makes the guard run in the browser before anything
 * renders, with a pending screen in the meantime.
 */
describe("auth-guarded routes render client-only", () => {
  const routes = {
    "/customer": CustomerRoute,
    "/runner": RunnerRoute,
    "/business": BusinessRoute,
    "/admin": AdminRoute,
  };

  for (const [path, route] of Object.entries(routes)) {
    it(`${path} skips SSR and shows a pending screen`, () => {
      expect(route.options.ssr).toBe(false);
      expect(route.options.pendingComponent).toBeTypeOf("function");
    });
  }
});

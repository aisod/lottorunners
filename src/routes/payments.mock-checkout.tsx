import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CustomerPageShell } from "@/components/customer-page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPaymentAmount } from "@/lib/payments/payment-display";
import {
  getMockCheckout,
  getPaymentsMode,
  mockCheckoutAction,
} from "@/lib/payments/payments.functions";

/**
 * DEV ONLY stand-in for PayToday's hosted checkout. The server refuses these calls outside
 * development / test, and this page shows "not available" there.
 */
export const Route = createFileRoute("/payments/mock-checkout")({
  validateSearch: (search: Record<string, unknown>): { token: string } => ({
    token: typeof search.token === "string" ? search.token : "",
  }),
  head: () => ({ meta: [{ title: "Test checkout — Lotto Runners" }] }),
  component: MockCheckoutPage,
});

type CheckoutState =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "error"; message: string }
  | { kind: "ready"; ref: string; amountNad: number; status: string };

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Something went wrong.";
}

function MockCheckoutPage() {
  const { token } = Route.useSearch();
  const [state, setState] = useState<CheckoutState>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const mode = await getPaymentsMode();
        if (!mode.testMode) {
          if (!cancelled) setState({ kind: "unavailable" });
          return;
        }
        if (!token) throw new Error("This checkout link has no payment token.");
        const checkout = await getMockCheckout({ data: { token } });
        if (!cancelled) setState({ kind: "ready", ...checkout });
      } catch (error) {
        if (!cancelled) setState({ kind: "error", message: errorMessage(error) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const finish = async (outcome: "paid" | "failed") => {
    setBusy(true);
    setActionError(null);
    try {
      const { returnPath } = await mockCheckoutAction({ data: { token, outcome } });
      window.location.assign(returnPath);
    } catch (error) {
      setActionError(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <CustomerPageShell width="sm" variant="auth">
      {state.kind === "loading" ? <Skeleton className="h-72 w-full rounded-3xl" /> : null}

      {state.kind === "unavailable" ? (
        <div className="rounded-3xl border border-border bg-card p-6 text-center">
          <h1 className="font-display text-lg font-bold">Not available</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The test checkout only runs on a developer machine.
          </p>
        </div>
      ) : null}

      {state.kind === "error" ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      {state.kind === "ready" ? (
        <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
          <div className="bg-amber-400 px-4 py-2 text-center text-xs font-black uppercase tracking-wider text-amber-950">
            TEST PAYMENT – no real money
          </div>
          <div className="space-y-5 p-6">
            <div className="text-center">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Mock checkout
              </div>
              <div className="mt-1 text-4xl font-black">{formatPaymentAmount(state.amountNad)}</div>
            </div>
            <dl className="space-y-1 rounded-2xl bg-muted/60 p-3 text-xs">
              <dt className="font-semibold text-muted-foreground">Reference</dt>
              <dd className="break-all font-mono">{state.ref}</dd>
            </dl>

            {actionError ? (
              <Alert variant="destructive">
                <AlertDescription>{actionError}</AlertDescription>
              </Alert>
            ) : null}

            {state.status === "pending" ? (
              <div className="flex flex-col gap-2">
                <Button size="lg" disabled={busy} onClick={() => void finish("paid")}>
                  Pay {formatPaymentAmount(state.amountNad)}
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void finish("failed")}
                >
                  Fail payment
                </Button>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    window.location.assign("/payments/return?ref=" + encodeURIComponent(state.ref))
                  }
                >
                  Leave checkout
                </Button>
              </div>
            ) : (
              <p className="text-center text-sm text-muted-foreground">
                This test payment is already {state.status}.
              </p>
            )}
          </div>
        </div>
      ) : null}
    </CustomerPageShell>
  );
}

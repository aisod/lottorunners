import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { CustomerPageShell } from "@/components/customer-page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPaymentAmount, paymentStatusDisplay } from "@/lib/payments/payment-display";
import { verifyPayment, verifyProductPayment } from "@/lib/payments/api-client";
import { BillingDownload } from "@/components/billing-download";
import type { PaymentStatus } from "@/lib/payments/types";

/**
 * Where the payment provider sends the customer back. Only `ref` is read: the provider's
 * `?status=` value is ignored and the server looks the payment up itself.
 */
export const Route = createFileRoute("/payments/return")({
  validateSearch: (search: Record<string, unknown>): { ref: string; product?: boolean } => ({
    ref: typeof search.ref === "string" ? search.ref : "",
    product: search.product === true || search.product === 1 || search.product === "1",
  }),
  head: () => ({ meta: [{ title: "Payment result — Lotto Runners" }] }),
  component: PaymentReturnPage,
});

type ReturnState =
  | { kind: "checking" }
  | { kind: "error"; message: string; signIn: boolean }
  | { kind: "review" }
  | { kind: "done"; status: PaymentStatus; amountNad: number };

const RESULT_COPY: Record<
  "success" | "pending" | "failed" | "neutral",
  { title: string; body: string }
> = {
  success: { title: "Payment received", body: "Thank you. Your payment is confirmed." },
  pending: {
    title: "Still pending",
    body: "If you left checkout early, the unpaid request expires after 30 minutes. If you paid, check again before retrying.",
  },
  failed: { title: "Payment failed", body: "Return to payments to try again." },
  neutral: { title: "Payment closed", body: "This payment is no longer open." },
};

function PaymentReturnPage() {
  const { ref, product } = Route.useSearch();
  const [state, setState] = useState<ReturnState>({ kind: "checking" });

  const check = useCallback(async () => {
    if (!ref) {
      setState({ kind: "error", message: "This link has no payment reference.", signIn: false });
      return;
    }
    setState({ kind: "checking" });
    try {
      if (product) {
        const result = await verifyProductPayment(ref);
        if (result.status === "refund_review") setState({ kind: "review" });
        else {
          const status =
            result.status === "confirmed"
              ? "completed"
              : result.status === "failed" || result.status === "refunded"
                ? result.status
                : "pending";
          setState({ kind: "done", status, amountNad: result.amountNad });
        }
      } else {
        const result = await verifyPayment(ref);
        setState({ kind: "done", status: result.status, amountNad: result.amountNad });
      }
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : "";
      const signIn = message.startsWith("Unauthorized");
      setState({
        kind: "error",
        message: signIn
          ? "Sign in to check this payment."
          : message || "We could not check this payment.",
        signIn,
      });
    }
  }, [ref, product]);

  useEffect(() => {
    void check();
  }, [check]);

  const display = state.kind === "done" ? paymentStatusDisplay(state.status) : null;
  const copy = display ? RESULT_COPY[display.tone] : null;

  return (
    <CustomerPageShell width="sm" variant="auth">
      <div className="space-y-5 rounded-3xl border border-border bg-card p-6 text-center">
        {state.kind === "checking" ? (
          <div className="space-y-3" aria-busy="true">
            <p className="text-sm text-muted-foreground">Checking your payment…</p>
            <Skeleton className="mx-auto h-10 w-40" />
          </div>
        ) : null}

        {state.kind === "error" ? (
          <Alert variant="destructive" className="text-left">
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        ) : null}

        {state.kind === "done" && copy && display ? (
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-black">{copy.title}</h1>
            <div className="text-3xl font-black text-primary">
              {formatPaymentAmount(state.amountNad)}
            </div>
            <p className="text-sm text-muted-foreground">{copy.body}</p>
            {state.status === "completed" && <BillingDownload kind="receipt" reference={ref} />}
          </div>
        ) : null}
        {state.kind === "review" && (
          <p role="status">Payment received. Operations will review your refund.</p>
        )}

        <div className="flex flex-col gap-2">
          {(state.kind === "done" && display?.tone === "pending") ||
          (state.kind === "error" && !state.signIn) ? (
            <Button size="lg" onClick={() => void check()}>
              Check again
            </Button>
          ) : null}
          {state.kind === "error" && state.signIn ? (
            <Button asChild size="lg">
              <Link to="/customer/signin">Sign in</Link>
            </Button>
          ) : null}
          <Button asChild size="lg" variant="outline">
            <Link to="/customer/payments">Back to payments</Link>
          </Button>
        </div>
      </div>
    </CustomerPageShell>
  );
}

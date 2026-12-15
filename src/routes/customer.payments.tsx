import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { BottomTabBar } from "@/components/bottom-tab-bar";
import { BillingDownload } from "@/components/billing-download";
import { CustomerPageShell } from "@/components/customer-page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { PayableJob, PaymentSummary } from "@/lib/payments/payment-handlers";
import {
  formatPaymentAmount,
  PAY_BUTTON_LABEL,
  PAYMENT_BADGE_CLASS,
  PAYMENT_TYPE_LABEL,
  paymentStatusDisplay,
} from "@/lib/payments/payment-display";
import { createPayment } from "@/lib/payments/api-client";
import {
  getPaymentsMode,
  listMyPayableJobs,
  listMyPayments,
} from "@/lib/payments/payments.functions";
import type { PaymentType } from "@/lib/payments/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/customer/payments")({
  head: () => ({
    meta: [
      { title: "Payments — Lotto Runners" },
      { name: "description", content: "Pay for your Lotto Runners jobs and see your payments." },
    ],
  }),
  component: CustomerPaymentsPage,
});

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; jobs: PayableJob[]; payments: PaymentSummary[] };

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Something went wrong.";
}

function CustomerPaymentsPage() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [testMode, setTestMode] = useState(false);
  const [available, setAvailable] = useState(false);
  const [paying, setPaying] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const mode = await getPaymentsMode();
      setAvailable(mode.available);
      setTestMode(mode.testMode && mode.available);
      const [jobs, payments] = await Promise.all([listMyPayableJobs(), listMyPayments()]);
      setState({ kind: "ready", jobs, payments });
    } catch (error) {
      setState({ kind: "error", message: errorMessage(error) });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pay = async (jobId: string, paymentType: PaymentType) => {
    setPaying(`${jobId}:${paymentType}`);
    setPayError(null);
    try {
      const result = await createPayment(jobId, paymentType);
      window.location.assign(result.paymentUrl);
    } catch (error) {
      setPayError(errorMessage(error));
      setPaying(null);
    }
  };

  return (
    <CustomerPageShell width="md" variant="plain" tabBar>
      <header className="sticky top-0 z-10 -mx-4 flex items-center gap-2 border-b border-border bg-card px-4 py-3 sm:-mx-6 sm:px-6">
        <Link
          to="/customer/wallet"
          aria-label="Back to wallet"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-primary hover:bg-secondary"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </Link>
        <h1 className="flex-1 text-center font-display text-lg font-bold text-primary">
          {testMode ? "Payments (test mode)" : "Payments"}
        </h1>
        <div className="h-9 w-9" />
      </header>

      <div className="space-y-6 py-4">
        {!available && state.kind !== "loading" && (
          <Alert>
            <AlertDescription>Online payments are switched off.</AlertDescription>
          </Alert>
        )}
        {testMode ? (
          <Alert>
            <AlertDescription>
              Test mode: payments go to a pretend checkout. No real money is charged.
            </AlertDescription>
          </Alert>
        ) : null}

        {payError ? (
          <Alert variant="destructive">
            <AlertDescription>{payError}</AlertDescription>
          </Alert>
        ) : null}

        {state.kind === "loading" ? (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
          </div>
        ) : null}

        {state.kind === "error" ? (
          <Alert variant="destructive">
            <AlertDescription className="space-y-3">
              <p>{state.message}</p>
              <Button size="sm" variant="outline" onClick={() => void load()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}

        {state.kind === "ready" ? (
          <>
            <section aria-labelledby="jobs-heading">
              <h2 id="jobs-heading" className="mb-2 text-sm font-bold">
                Your jobs
              </h2>
              {state.jobs.length === 0 ? (
                <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
                  You have no jobs to pay for yet.
                </p>
              ) : (
                <ul className="space-y-3">
                  {state.jobs.map((job) => (
                    <li key={job.id} className="rounded-2xl border border-border bg-card p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate font-semibold capitalize">{job.serviceType}</div>
                          <div className="line-clamp-2 text-xs text-muted-foreground">
                            {job.summary}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-bold">{formatPaymentAmount(job.fareNad)}</div>
                          <div className="text-xs capitalize text-muted-foreground">
                            {job.status.replace(/_/g, " ")}
                          </div>
                        </div>
                      </div>
                      {job.paidTypes.length > 0 ? (
                        <p className="mt-2 text-xs text-emerald-700">
                          Paid: {job.paidTypes.map((t) => PAYMENT_TYPE_LABEL[t]).join(", ")}
                        </p>
                      ) : null}
                      {available && job.allowed.length > 0 ? (
                        <div className="mt-3 flex flex-col gap-2">
                          {job.allowed.map(({ paymentType, amountNad }) => {
                            const key = `${job.id}:${paymentType}`;
                            return (
                              <Button
                                key={paymentType}
                                className="w-full"
                                variant={paymentType === "full" ? "default" : "outline"}
                                disabled={paying !== null}
                                onClick={() => void pay(job.id, paymentType)}
                              >
                                {paying === key
                                  ? "Opening checkout…"
                                  : `${PAY_BUTTON_LABEL[paymentType]} · ${formatPaymentAmount(amountNad)}`}
                              </Button>
                            );
                          })}
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="history-heading">
              <h2 id="history-heading" className="mb-2 text-sm font-bold">
                Payment history
              </h2>
              {state.payments.length === 0 ? (
                <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
                  No payments yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {state.payments.map((payment) => {
                    const display = paymentStatusDisplay(payment.status);
                    return (
                      <li
                        key={payment.ref}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold">
                            {PAYMENT_TYPE_LABEL[payment.paymentType]}
                          </div>
                          <div className="truncate text-xs text-muted-foreground">
                            {new Date(payment.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="font-bold">
                            {formatPaymentAmount(payment.amountNad)}
                          </span>
                          <Badge className={cn(PAYMENT_BADGE_CLASS[display.tone])}>
                            {display.label}
                          </Badge>
                          {display.tone === "pending" ? (
                            <Link
                              to="/payments/return"
                              search={{ ref: payment.ref }}
                              className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
                            >
                              Check status
                            </Link>
                          ) : null}
                          {(payment.status === "completed" || payment.status === "refunded") && (
                            <BillingDownload kind="receipt" reference={payment.ref} />
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        ) : null}
      </div>

      <BottomTabBar />
    </CustomerPageShell>
  );
}

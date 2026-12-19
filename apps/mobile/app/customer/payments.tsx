import { useOnlinePaymentsEnabled } from "../../src/pricing";
import { useRef, useState } from "react";
import { Modal } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { Button, Card, EmptyState } from "../../src/ui";
import {
  isCheckoutReturn,
  optionsFor,
  paymentClient,
  type Checkout,
  type PaymentType,
} from "../../src/payments";
import { localEndpoint } from "../../src/supabase";
import { Transactions } from "../../src/components/Transactions";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Title, Body, ListRow } from "../../src/ui";

const api = process.env.EXPO_PUBLIC_API_URL?.trim();
const origin = __DEV__ && api && localEndpoint(api) ? new URL(api).origin : null;
const labels = {
  full: "Pay in full",
  first_half: "Pay first half",
  second_half: "Pay second half",
};

export default function Payments() {
  const s = useStore();
  const onlinePaymentsEnabled = useOnlinePaymentsEnabled(s.user.email);
  const mine = s.jobs.filter((j) => j.customer === s.user.email && j.status !== "cancelled");
  const session = s.account.session;
  const client = onlinePaymentsEnabled && origin && session ? paymentClient(origin, session.access_token) : null;
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  async function run(action: (api: ReturnType<typeof paymentClient>) => Promise<void>) {
    if (locked.current || !client) return;
    locked.current = true;
    setBusy(true);
    setMessage("");
    try {
      await action(client);
    } catch {
      setMessage("Could not confirm payment. Check your payment history before trying again.");
    } finally {
      void s.wallet.retry();
      locked.current = false;
      setBusy(false);
    }
  }
  function pay(jobId: string, type: PaymentType) {
    void run(async (api) => setCheckout(await api.create(jobId, type)));
  }
  function check(ref: string) {
    setCheckout(null);
    void run(async (api) => setMessage(await api.verify(ref)));
  }
  return (
    <Page title="Payments">
      <Body muted>
        {client
          ? "Test checkout only. No real money is charged."
          : "Online payments are switched off."}
      </Body>
      {busy && <Body>Checking payment…</Body>}
      {!!message && <Body>{message}</Body>}
      <Title>Booking fares</Title>
      {mine.length === 0 && <EmptyState message="No booking fares yet." />}
      {mine.map((job) => (
        <Card key={job.id}>
          <ListRow
            title={job.variant || s.services[job.service].label}
            subtitle={s.statusLabels[job.status] + " · " + job.to}
            value={"N$ " + job.fareNad.toFixed(2)}
          />
          {client &&
            !s.wallet.error &&
            !s.wallet.loading &&
            optionsFor(job, s.wallet.data).map((type) => (
              <Button
                key={type}
                label={labels[type]}
                disabled={busy}
                variant={type === "first_half" ? "secondary" : "primary"}
                onPress={() => pay(job.id, type)}
              />
            ))}
          {client &&
            s.wallet.data
              .filter(
                (row) =>
                  row.jobId === job.id &&
                  row.ref &&
                  (row.status === "pending" || row.status === "processing"),
              )
              .map((row) => (
                <Button
                  key={row.id}
                  variant="subtle"
                  label={"Check payment · N$ " + Math.abs(row.amount).toFixed(2)}
                  disabled={busy}
                  onPress={() => check(row.ref!)}
                />
              ))}
        </Card>
      ))}
      <Title>Payment history</Title>
      <Transactions />
      {checkout && (
        <Modal onRequestClose={() => check(checkout.ref)}>
          <SafeAreaView style={{ flex: 1 }}>
            <Button
              label="Close and check payment"
              variant="secondary"
              onPress={() => check(checkout.ref)}
            />
            <WebView
              source={{ uri: checkout.url }}
              incognito
              onShouldStartLoadWithRequest={({ url }) => {
                if (isCheckoutReturn(url, checkout)) {
                  check(checkout.ref);
                  return false;
                }
                return url === checkout.url || url === "about:blank";
              }}
              onNavigationStateChange={({ url }) => {
                if (isCheckoutReturn(url, checkout)) check(checkout.ref);
              }}
              onError={() => check(checkout.ref)}
            />
          </SafeAreaView>
        </Modal>
      )}
    </Page>
  );
}

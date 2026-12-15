import { useRef, useState, type ReactNode } from "react";
import { router } from "expo-router";
import { Modal } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { db, productApiOrigin as origin } from "../supabase";
import { useStore } from "../store";
import { Body, Button, Card, Title } from "../ui";
import { ErrorText, useAction } from "../ui/Forms";
import { useResource } from "../workspace-data";
import { BillingDownload } from "./BillingDownload";

export type OrderKind = "bus" | "package" | "contract";
export type ProductSelection = {
  kind: OrderKind;
  item: string;
  quantity?: number;
  weekdays?: number[];
  time?: string;
  renewedFrom?: string;
};

type Order = {
  id: string;
  kind: OrderKind;
  label: string;
  status: string;
  quantity: number;
  amount_nad: number;
  hold_until?: string;
  terms: { departure_at?: string };
};
type Checkout = { id: string; url: string };

export const orderStatus: Record<string, string> = {
  pending: "Payment pending",
  confirmed: "Payment confirmed",
  failed: "Payment failed",
  refund_review: "Payment received. Refund review is pending.",
  refunded: "Refunded",
};

export function windhoekTime(value: string) {
  return new Intl.DateTimeFormat("en-NA", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Windhoek",
  }).format(new Date(value));
}

export function ProductCheckout({
  kind,
  onChange,
  children,
}: {
  kind: OrderKind;
  onChange?: () => void;
  children: (start: (choice: ProductSelection) => void, busy: boolean) => ReactNode;
}) {
  const { account } = useStore();
  const session = account.session;
  return session ? (
    <CheckoutSession
      key={session.user.id}
      access={session.access_token}
      kind={kind}
      onChange={onChange}
    >
      {children}
    </CheckoutSession>
  ) : (
    <>
      <Body>Sign in to book and view your orders.</Body>
      <Button label="Sign in" onPress={() => router.push("/customer/signin")} />
    </>
  );
}

function CheckoutSession({
  access,
  kind,
  children,
  onChange,
}: {
  access: string;
  kind: OrderKind;
  onChange?: () => void;
  children: (start: (choice: ProductSelection) => void, busy: boolean) => ReactNode;
}) {
  const { account } = useStore();
  const load = useResource(account.profile, loadOrders, () => []);
  const orders = load.data.filter((order) => order.kind === kind);
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [status, setStatus] = useState("");
  const open = useRef<string | null>(null);
  const retry = useRef<{ selection: string; request: string } | null>(null);
  async function post(payload: object) {
    if (!origin) throw Error("Hosted checkout unavailable.");
    const response = await fetch(origin + "/api/payments/product", {
      method: "POST",
      headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "error",
    });
    const result = await response.json();
    if (!response.ok) throw Error(String(result.error || "Hosted checkout unavailable."));
    return result as { id: string; paymentUrl?: string; status?: string };
  }

  const action = useAction(async (choice: ProductSelection | { id: string; verify: boolean }) => {
    try {
      if ("id" in choice && choice.verify) {
        const result = await post({ action: "verify", id: choice.id });
        setStatus(orderStatus[result.status ?? ""] ?? "Check your order for the latest status.");
        if (result.status !== "pending") retry.current = null;
        return;
      }
      let result: Awaited<ReturnType<typeof post>>;
      if ("id" in choice) {
        result = await post({ action: "resume", id: choice.id });
      } else {
        const selection = JSON.stringify(choice);
        if (retry.current?.selection !== selection) {
          const nonce = await db?.rpc("new_product_order_request");
          if (typeof nonce?.data !== "string") throw Error("Could not start checkout.");
          retry.current = { selection, request: nonce.data };
        }
        result = await post({ action: "start", ...choice, request: retry.current.request });
      }
      const target = new URL(result.paymentUrl ?? "", origin ?? undefined);
      const local =
        __DEV__ && target.origin === origin && target.pathname === "/payments/mock-checkout";
      const hosted = !__DEV__ && target.origin === "https://admin.today.com.na";
      if (!local && !hosted) throw Error("Invalid checkout address.");
      open.current = result.id;
      setCheckout({ id: result.id, url: target.href });
      setStatus("");
    } finally {
      void load.retry();
      onChange?.();
    }
  }, "Could not open or check payment. Review your recent orders before trying again.");

  function verify(id: string) {
    if (open.current !== id) return;
    open.current = null;
    setCheckout(null);
    void action.run({ id, verify: true });
  }
  function allowNavigation(url: string, payment: Checkout) {
    try {
      const target = new URL(url);
      if (
        target.origin === origin &&
        target.pathname === "/payments/return" &&
        target.searchParams.get("ref") === payment.id
      ) {
        verify(payment.id);
        return false;
      }
      return (
        url === payment.url ||
        url === "about:blank" ||
        (!__DEV__ && target.origin === new URL(payment.url).origin)
      );
    } catch {
      return false;
    }
  }

  return (
    <>
      {children((choice) => void action.run(choice), action.busy || !origin)}
      {!origin && <Body muted>Hosted checkout is unavailable on this build.</Body>}
      <ErrorText message={action.error || load.error} />
      {!!status && <Body>{status}</Body>}
      <Title>Recent orders</Title>
      {orders.length === 0 && !load.loading && <Body muted>No orders yet.</Body>}
      {orders.map((order) => {
        const expired = order.hold_until && Date.parse(order.hold_until) <= Date.now();
        return (
          <Card key={order.id}>
            <Title>{order.label}</Title>
            <Body>
              N$ {Number(order.amount_nad).toFixed(2)} · {orderStatus[order.status] ?? order.status}
            </Body>
            {order.kind === "bus" && order.terms.departure_at && (
              <>
                <Body>
                  {windhoekTime(order.terms.departure_at)} · Seats {order.quantity}
                </Body>
                {order.status === "pending" && order.hold_until && (
                  <Body>
                    {expired
                      ? "Seat hold expired"
                      : "Seats held until " + windhoekTime(order.hold_until)}
                  </Body>
                )}
                {order.status === "confirmed" && <Body>Ticket {order.id}</Body>}
              </>
            )}
            {order.status === "pending" && !expired && (
              <Button
                label="Resume checkout"
                variant="secondary"
                disabled={action.busy || !origin}
                onPress={() => action.run({ id: order.id, verify: false })}
              />
            )}
            {(order.status === "pending" || order.status === "failed") && (
              <Button
                label="Check payment"
                variant="subtle"
                disabled={action.busy || !origin}
                onPress={() => action.run({ id: order.id, verify: true })}
              />
            )}
            {order.status === "confirmed" && (
              <BillingDownload kind="receipt" reference={order.id} />
            )}
          </Card>
        );
      })}
      {checkout && (
        <Modal onRequestClose={() => verify(checkout.id)}>
          <SafeAreaView style={{ flex: 1 }}>
            <Button
              label="Close and check payment"
              variant="secondary"
              onPress={() => verify(checkout.id)}
            />
            <WebView
              source={{ uri: checkout.url }}
              incognito
              onShouldStartLoadWithRequest={({ url }) => allowNavigation(url, checkout)}
              onNavigationStateChange={({ url }) => {
                allowNavigation(url, checkout);
              }}
              onError={() => verify(checkout.id)}
            />
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}

async function loadOrders(client: NonNullable<typeof db>): Promise<Order[]> {
  const result = await client.rpc("my_product_orders");
  if (!result.data) throw Error("Orders unavailable.");
  return result.data;
}

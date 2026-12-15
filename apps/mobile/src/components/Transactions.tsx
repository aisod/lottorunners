import { useStore } from "../store";
import { ListRow } from "../ui";
import { LoadState } from "../ui/LoadState";
import { BillingDownload } from "./BillingDownload";
import { Fragment } from "react";
export function Transactions() {
  const { wallet, role, account } = useStore();
  const entries = role === "runner" && !account.configured ? [] : wallet.data;
  return (
    <LoadState
      state={wallet}
      empty={
        !entries.length && (role === "runner" ? "No payout requests yet." : "No transactions yet.")
      }
    >
      {entries.map((tx) => (
        <Fragment key={tx.id}>
          <ListRow
            title={tx.label}
            subtitle={tx.date}
            value={(tx.amount < 0 ? "−" : "") + "N$ " + Math.abs(tx.amount).toFixed(2)}
            icon="wallet-outline"
          />
          {tx.ref && (tx.status === "completed" || tx.status === "refunded") && (
            <BillingDownload kind="receipt" reference={tx.ref} />
          )}
        </Fragment>
      ))}
    </LoadState>
  );
}

import { useStore } from "../../src/store";
import Wallet from "../customer/wallet";
import Earnings from "../runner/earnings";
import Invoices from "../business/invoicing";
export default function FinanceTab() {
  const { role } = useStore();
  return role === "runner" ? <Earnings /> : role === "business" ? <Invoices /> : <Wallet />;
}

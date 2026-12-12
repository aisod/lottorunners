import { Redirect } from "expo-router";
import Wallet from "../customer/wallet";
import { useStore } from "../../src/store";
export default function WalletTab() {
  return useStore().role === "customer" ? <Wallet /> : <Redirect href="/" />;
}

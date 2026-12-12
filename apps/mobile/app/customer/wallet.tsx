import { Transactions } from "../../src/components/Transactions";
import { router } from "expo-router";
import { Page } from "../../src/ui/Forms";
import { SectionTitle, Body, ListRow } from "../../src/ui";

export default function Wallet() {
  return (
    <Page title="Wallet">
      <SectionTitle>Recent transactions</SectionTitle>
      <Transactions />
      <ListRow
        icon="receipt-outline"
        title="Booking payments"
        subtitle="View fares and payment history"
        onPress={() => router.push("/customer/payments")}
      />
      <Body muted>Top-ups and transfers are unavailable.</Body>
    </Page>
  );
}

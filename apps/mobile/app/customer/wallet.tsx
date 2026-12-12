import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice } from "../../src/ui/Forms";
import { Title, Body, Card, Button } from "../../src/ui";

export default function Wallet() {
  const s = useStore();
  return (
    <Page title="Wallet">
      <Card>
        <Body>Balance</Body>
        <Title>Coming soon</Title>
        <Button label="Top up" disabled onPress={() => {}} />
        <Button label="Send" disabled onPress={() => {}} />
        <Body muted>Wallet transfers are unavailable.</Body>
      </Card>
      <Choice
        label="Payments"
        detail="Pay for a job and see your payments"
        onPress={() => router.push("/customer/payments")}
      />
      <Title>Recent transactions</Title>
      {s.transactions.map((tx) => (
        <Card key={tx.label}>
          <Title>{tx.label}</Title>
          <Body>{tx.date}</Body>
          <Body>
            {tx.amount < 0 ? "−" : "+"}N$ {Math.abs(tx.amount).toFixed(2)}
          </Body>
        </Card>
      ))}
    </Page>
  );
}

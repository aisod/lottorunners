import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Title, Body, Card } from "../../src/ui";
import { useBusinessReport } from "../../src/business";
import { colors } from "../../src/ui/theme";
import { View } from "react-native";
export default function SpendingAnalytics() {
  const s = useStore();
  const r = useBusinessReport();
  const now = new Date();
  const trend = Array.from({ length: 5 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 4 + i, 1);
    const key = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0")].join("-");
    return {
      label: d.toLocaleString(undefined, { month: "short" }),
      amount: r.months.get(key) ?? 0,
    };
  });
  const max = Math.max(1, ...trend.map((t) => t.amount));
  return (
    <Page title="Spending analytics">
      <Card>
        <Body>Monthly dispatch estimates · N$ {r.mtdSpend.toFixed(2)}</Body>
        <Body>High-value flags · {r.flags}</Body>
        <Body>Top service (MTD) · {r.top}</Body>
      </Card>
      <Title>Spend trend</Title>
      <Body>Your business dispatches · last five months.</Body>
      {trend.map((t) => (
        <View key={t.label}>
          <Body>
            {t.label} · N$ {t.amount.toFixed(2)}
          </Body>
          <View
            style={{
              height: 7,
              backgroundColor: colors.primary,
              width: `${(100 * t.amount) / max}%`,
            }}
          />
        </View>
      ))}
      <Title>Recent dispatches</Title>
      {r.dispatches.slice(0, 8).map((j) => (
        <Card key={j.id}>
          <Title>{j.batch}</Title>
          <Body>
            {s.statusLabels[j.status]} · N$ {j.fareNad.toFixed(2)}
          </Body>
        </Card>
      ))}
      {!r.dispatches.length && <Body>No business jobs yet.</Body>}
    </Page>
  );
}

import { Body, Button, Card, SectionTitle, ListRow } from "./index";
import type { ServiceType, Stops } from "../data";
import { useBookingQuote } from "../quote";
export function BookingFareBar({
  service,
  stops,
  label,
  onPress,
}: {
  service: ServiceType;
  stops?: Stops;
  label: string;
  onPress: () => void;
}) {
  const quote = useBookingQuote(service, stops);
  return <FareBar amount={quote.total} label={label} onPress={onPress} />;
}
export const money = (value: number) => "N$ " + value.toFixed(2);
export function FareBar({
  amount,
  label,
  onPress,
}: {
  amount: number;
  label: string;
  onPress: () => void;
}) {
  return (
    <>
      <Body>Estimated fare · {money(amount)}</Body>
      <Button label={label} onPress={onPress} />
    </>
  );
}
export function FareCard({
  base,
  total,
  distance,
  percent,
}: {
  base: number;
  total: number;
  distance: number;
  percent: number;
}) {
  const fee = Math.round(total * percent) / 100;
  const netBase = Math.min(total - fee, Math.round(base * (100 - percent)) / 100);
  return (
    <Card variant="tinted">
      <SectionTitle>Fare breakdown</SectionTitle>
      <ListRow title="Base fare" value={money(netBase)} />
      <ListRow
        title={"Distance · " + distance.toFixed(1) + " km"}
        value={money(total - fee - netBase)}
      />
      <ListRow title="Platform fee" value={money(fee)} />
      <ListRow title="Total" value={money(total)} />
    </Card>
  );
}

import { useWindowDimensions, View } from "react-native";
import { Body, Button, Card, SectionTitle, ListRow } from "./index";
import type { ServiceType, Stops } from "../data";
import { useBookingQuote } from "../quote";
export function BookingFareBar({
  service,
  stops,
  disabled,
  label,
  onPress,
}: {
  service: ServiceType;
  stops?: Stops;
  disabled?: boolean;
  label: string;
  onPress: () => void;
}) {
  const quote = useBookingQuote(service, stops);
  return (
    <FareBar
      disabled={disabled}
      caption={quote.hasRoute ? "Estimated fare" : "Starting fare"}
      amount={quote.hasRoute ? quote.total : quote.base}
      label={label}
      onPress={onPress}
    />
  );
}
const money = (value: number) => "N$ " + value.toFixed(2);
export function FareBar({
  amount,
  label,
  onPress,
  disabled = false,
  caption = "Estimated fare",
}: {
  amount: number;
  disabled?: boolean;
  caption?: string;
  label: string;
  onPress: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const horizontal = width > 360 && fontScale <= 1.2;
  return (
    <View
      style={{
        flexDirection: horizontal ? "row" : "column",
        alignItems: horizontal ? "center" : "stretch",
        gap: 12,
      }}
    >
      <View style={horizontal && { flex: 1 }}>
        <Body muted>{caption}</Body>
        <SectionTitle>{money(amount)}</SectionTitle>
      </View>
      <View style={horizontal && { flex: 1 }}>
        <Button label={label} disabled={disabled} onPress={onPress} />
      </View>
    </View>
  );
}
export function FareCard({
  base,
  total,
  distance,
  distanceFee,
  minimumApplied,
  extra,
}: {
  base: number;
  total: number;
  distance: number;
  distanceFee: number;
  minimumApplied: boolean;
  extra: number;
}) {
  return (
    <Card variant="tinted">
      <SectionTitle>Fare breakdown</SectionTitle>
      <ListRow title="Base fare" value={money(base)} />
      {minimumApplied ? <ListRow title="Minimum fare" value={money(total)} /> : <ListRow
        title={"Distance · " + distance.toFixed(1) + " km"}
        value={money(distanceFee)}
      />}
      {!minimumApplied && extra > 0 && <ListRow title="Additional charge" value={money(extra)} />}
      <ListRow title="Total" value={money(total)} />
    </Card>
  );
}

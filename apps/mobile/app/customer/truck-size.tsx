import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";

export default function TruckSize() {
  const s = useStore();
  return (
    <Page title="Truck & moving">
      <Title>Select truck size</Title>
      <Body>Choose the best fit for your logistics needs.</Body>
      {s.trucks.map((truck) => (
        <Choice
          key={truck.id}
          label={truck.label}
          detail={truck.description}
          selected={truck.id === s.truck.id}
          onPress={() => s.setTruck(truck)}
        >
          <Body>Base fare: N$ {truck.base.toLocaleString()}</Body>
          <Body>Max capacity: {truck.capacity}</Body>
        </Choice>
      ))}
      <Card>
        <Body>Subtotal from N$ {s.truck.base.toLocaleString()}</Body>
        <Body muted>Distance is added on the next step.</Body>
      </Card>
      <Button
        label="Continue"
        onPress={() => {
          s.selectService("truck");
          router.push("/customer/moving-details");
        }}
      />
    </Page>
  );
}

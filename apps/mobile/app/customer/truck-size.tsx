import { BookingFareBar } from "../../src/ui/Fare";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice } from "../../src/ui/Forms";
import { Title, Body, Card } from "../../src/ui";
import { BrandArt } from "../../src/components/BrandArt";

export default function TruckSize() {
  const s = useStore();
  return (
    <Page
      title="Choose a truck"
      step="Step 1 of 3"
      footer={
        <BookingFareBar
          service="truck"
          label="Continue"
          onPress={() => {
            s.selectService("truck");
            router.push("/customer/moving-details");
          }}
        />
      }
    >
      <Title>Select truck size</Title>
      <Body>Choose the best fit for your logistics needs.</Body>
      {s.trucks.map((truck) => (
        <Choice
          key={truck.id}
          label={truck.label}
          art={<BrandArt name={truck.id === "small" ? "smallTruck" : "truck"} size={56} />}
          detail={truck.description}
          selected={truck.id === s.truck.id}
          onPress={() => s.setTruck(truck)}
        >
          <Body>Base fare · N$ {truck.base.toFixed(2)}</Body>
          <Body>Max capacity: {truck.capacity}</Body>
        </Choice>
      ))}
      <Card>
        <Body>Subtotal from N$ {s.truck.base.toFixed(2)}</Body>
        <Body muted>Distance is added on the next step.</Body>
      </Card>
    </Page>
  );
}

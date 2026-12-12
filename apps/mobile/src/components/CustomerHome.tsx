import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useState, type ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { ServiceType } from "../data";
import { useStore } from "../store";
import { Body, Screen, Title } from "../ui";
import { colors } from "../ui/theme";
import { RouteStops } from "./RouteStops";
import { Choice } from "../ui/Forms";
import { Map } from "./Map";

const choices: {
  service: ServiceType;
  icon: ComponentProps<typeof Ionicons>["name"];
  path: `/${string}`;
}[] = [
  { service: "errand", icon: "cart-outline", path: "/customer/choose-errand-type" },
  { service: "ride", icon: "car-outline", path: "/customer/choose-service" },
  { service: "delivery", icon: "cube-outline", path: "/customer/delivery-request" },
  { service: "truck", icon: "bus-outline", path: "/customer/truck-size" },
];

export function CustomerHome() {
  const { home, stops, setStops, nearbyRunners, services, selectedService, selectService } =
    useStore();
  const [mapVersion, recenter] = useState(0);
  const [pin, setPin] = useState<"pickup" | "destination">("destination");
  return (
    <Screen>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Home location"
        onPress={() => recenter((v) => v + 1)}
      >
        <Title>{home.label}</Title>
        <Body>{home.address}</Body>
      </Pressable>
      <RouteStops stops={stops} onChange={setStops} />
      <Choice
        label={pin === "pickup" ? "Tap map to set pickup" : "Tap map to set destination"}
        detail="Switch pin"
        onPress={() => setPin(pin === "pickup" ? "destination" : "pickup")}
      />
      <Map
        key={mapVersion}
        center={stops.pickup?.point ?? home.point}
        destination={stops.destination?.point}
        runners={nearbyRunners}
        onPick={(point) => {
          setStops({
            ...stops,
            [pin]: { label: point.lat.toFixed(5) + ", " + point.lng.toFixed(5), point },
          });
          setPin("destination");
        }}
      />
      <Body muted>Device location placeholder · Showing a mock pickup in Windhoek.</Body>
      <View style={styles.row}>
        {choices.map(({ service, icon, path }) => (
          <Pressable
            key={service}
            accessibilityRole="button"
            accessibilityState={{ selected: selectedService === service }}
            onPress={() => {
              selectService(service);
              router.push(path);
            }}
            style={[styles.choice, selectedService === service && styles.selected]}
          >
            <Ionicons
              name={icon}
              size={24}
              color={selectedService === service ? "white" : colors.primary}
            />
            <Text style={[styles.label, selectedService === service && styles.activeLabel]}>
              {services[service].label}
            </Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 6 },
  choice: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#e6f2fa",
  },
  selected: { backgroundColor: colors.primary },
  label: { color: colors.primary, fontSize: 12, fontWeight: "700" },
  activeLabel: { color: "white" },
});

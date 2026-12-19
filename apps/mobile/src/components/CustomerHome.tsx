import { router } from "expo-router";
import { useState } from "react";
import { Keyboard, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "react-native-safe-area-context";
import { customerBookingEntry } from "../customer-booking-entry";
import type { MapPoint, ServiceType } from "../data";
import { useStore } from "../store";
import { ListRow, Screen } from "../ui";
import { ErrorText } from "../ui/Forms";
import { colors, fonts } from "../ui/theme";
import { BrandArt, ServiceTileArt } from "./BrandArt";
import { Map } from "./Map";
import { MapAddressPrompt } from "./MapAddressPrompt";
import { RouteStops } from "./RouteStops";

const choices: { id: ServiceType; subtitle: string; heading: string }[] = [
  { id: "ride", subtitle: "Get a lift", heading: "Your ride" },
  { id: "errand", subtitle: "Shopping & tasks", heading: "Your errand" },
  { id: "delivery", subtitle: "Send a parcel", heading: "Your delivery" },
  { id: "truck", subtitle: "Move large items", heading: "Your move" },
];
const tileBackground = "#EEF2F7";

export function CustomerHome() {
  const {
    home,
    stops,
    setStops,
    services,
    selectedService,
    selectService,
    places,
    notices,
    jobs,
    user,
  } = useStore();
  const service = selectedService ?? "ride";
  const entry = customerBookingEntry(service, stops);
  const [pin, setPin] = useState<"pickup" | "destination">(stops.pickup ? "destination" : "pickup");
  const [revision, setRevision] = useState(0);
  const [point, setPoint] = useState<MapPoint | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [showCity, setShowCity] = useState(false);
  const [showError, setShowError] = useState(false);
  const unread = notices.data.filter((notice) => !notice.read_at).length;
  const bookings = jobs.filter(
    (job) =>
      job.customer === user.email &&
      !job.batch &&
      job.status !== "completed" &&
      job.status !== "cancelled",
  );
  const scheduled = (job: (typeof bookings)[number]) =>
    job.status === "pending" && !!job.scheduledAt && job.scheduledAt > Date.now();
  const active = bookings.find((job) => !scheduled(job)) ?? bookings[0];
  function pickPlace(place: NonNullable<typeof stops.pickup>) {
    setStops({ ...stops, [pin]: place });
    if (pin === "pickup") setPin("destination");
    setRevision((n) => n + 1);
    Keyboard.dismiss();
  }
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safe}>
      <Screen>
        <View style={styles.header}>
          <View style={styles.identity}>
            <BrandArt name="logo" size={56} />
            <View style={{ flexShrink: 1 }}>
              <Text style={styles.brand}>Lotto Runners</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose city"
                onPress={() => setShowCity(true)}
                style={styles.location}
              >
                <Ionicons name="location" size={18} color={colors.primary} />
                <Text style={styles.locationText}>Windhoek</Text>
                <Ionicons name="chevron-down" size={16} color={colors.body} />
              </Pressable>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Notifications, ${unread} unread`}
            style={styles.bell}
            onPress={() => router.push("/notifications")}
          >
            <Ionicons name="notifications-outline" size={24} color={colors.ink} />
            {unread > 0 && <View style={styles.unread} />}
          </Pressable>
        </View>
        <Text accessibilityRole="header" style={styles.title}>
          What do you need?
        </Text>
        <View style={styles.grid}>
          {choices.map((choice) => (
            <Pressable
              key={choice.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: service === choice.id }}
              onPress={() => selectService(choice.id)}
              style={[styles.tile, service === choice.id && styles.selected]}
            >
              <ServiceTileArt service={choice.id} />
              {service === choice.id && (
                <Ionicons
                  name="checkmark-circle"
                  size={24}
                  color={colors.primary}
                  style={styles.check}
                />
              )}
              <Text style={styles.tileTitle}>{services[choice.id].label}</Text>
              <Text style={styles.subtitle}>{choice.subtitle}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {choices.find((c) => c.id === service)?.heading}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowMap(true)}
            style={styles.location}
          >
            <Ionicons name="map-outline" size={20} color={colors.primary} />
            <Text style={styles.link}>Use map</Text>
          </Pressable>
        </View>
        <RouteStops
          key={revision}
          stops={stops}
          onChange={setStops}
          onFocusStop={setPin}
          pickupLabel="Pickup"
        />
        <View style={styles.chips}>
          {(["Home", "Work"] as const).map((name) => (
            <Pressable
              key={name}
              accessibilityRole="button"
              style={styles.chip}
              onPress={() => {
                const place = places.find(
                  (p) => p.nickname.trim().toLowerCase() === name.toLowerCase(),
                );
                if (place) pickPlace(place);
                else router.push("/customer/saved-addresses");
              }}
            >
              <Ionicons
                name={name === "Home" ? "home-outline" : "briefcase-outline"}
                size={19}
                color={colors.ink}
              />
              <Text style={styles.chipText}>{name}</Text>
            </Pressable>
          ))}
        </View>
        {showError && entry.error && <ErrorText message={entry.error} />}
        <Pressable
          accessibilityRole="button"
          style={styles.primary}
          onPress={() => {
            if (!entry.path) {
              setShowError(true);
              setPin(stops.pickup ? "destination" : "pickup");
              return;
            }
            setShowError(false);
            selectService(service);
            router.push(entry.path);
          }}
        >
          <Text style={styles.primaryText}>See prices</Text>
          <Ionicons name="arrow-forward" size={22} color={colors.canvas} />
        </Pressable>
        {active && (
          <ListRow
            icon="navigate-outline"
            title={scheduled(active) ? "Scheduled booking" : "Track your booking"}
            subtitle={active.to}
            onPress={() =>
              router.push({
                pathname: scheduled(active)
                  ? "/customer/scheduled-booking"
                  : "/customer/live-job-tracking",
                params: { id: active.id },
              })
            }
          />
        )}
      </Screen>
      <Modal
        transparent
        visible={showCity}
        animationType="slide"
        onRequestClose={() => setShowCity(false)}
      >
        <View style={styles.overlay}>
          <Pressable
            style={styles.backdrop}
            onPress={() => setShowCity(false)}
            accessibilityLabel="Close city picker"
            accessibilityRole="button"
          />
          <View style={styles.sheet}>
            <Text style={styles.sectionTitle}>Choose your city</Text>
            <ListRow title="Windhoek" icon="location-outline" onPress={() => setShowCity(false)} />
          </View>
        </View>
      </Modal>
      <Modal visible={showMap} animationType="slide" onRequestClose={() => setShowMap(false)}>
        <SafeAreaView style={styles.mapScreen}>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Choose {pin}</Text>
            <Pressable accessibilityRole="button" onPress={() => setShowMap(false)}>
              <Text style={styles.link}>Done</Text>
            </Pressable>
          </View>
          <Text style={styles.subtitle}>Tap the map to choose a location.</Text>
          <Map
            height={400}
            center={stops[pin]?.point ?? home.point}
            runners={[]}
            onPick={setPoint}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => setPin(pin === "pickup" ? "destination" : "pickup")}
          >
            <Text style={styles.link}>Switch to {pin === "pickup" ? "destination" : "pickup"}</Text>
          </Pressable>
          <MapAddressPrompt
            point={point}
            onCancel={() => setPoint(null)}
            onChoose={(stop) => {
              pickPlace(stop);
              setPoint(null);
              setShowMap(false);
            }}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  identity: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  brand: { fontFamily: fonts.bold, fontSize: 23, color: colors.ink },
  location: { flexDirection: "row", alignItems: "center", gap: 4 },
  locationText: { fontFamily: fonts.medium, fontSize: 16, color: colors.body },
  bell: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  unread: {
    position: "absolute",
    top: 9,
    right: 10,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  title: { fontFamily: fonts.heavy, fontSize: 32, color: colors.ink, marginTop: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: {
    width: "48%",
    flexGrow: 1,
    minHeight: 175,
    borderRadius: 20,
    backgroundColor: tileBackground,
    borderWidth: 2,
    borderColor: "transparent",
    padding: 12,
    justifyContent: "flex-end",
  },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  check: { position: "absolute", top: 8, right: 8 },
  tileTitle: { fontFamily: fonts.bold, fontSize: 21, color: colors.ink },
  subtitle: { fontFamily: fonts.regular, fontSize: 15, color: colors.body },
  section: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 24, color: colors.ink, flexShrink: 1 },
  link: { fontFamily: fonts.semibold, fontSize: 15, color: colors.primary },
  chips: { flexDirection: "row", gap: 12 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: colors.body,
    borderRadius: 30,
    minHeight: 44,
    paddingHorizontal: 20,
  },
  chipText: { fontFamily: fonts.semibold, color: colors.ink, fontSize: 15 },
  primary: {
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  primaryText: { fontFamily: fonts.bold, fontSize: 17, color: colors.canvas },
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
  backdrop: { flex: 1 },
  sheet: {
    backgroundColor: colors.canvas,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
  },
  mapScreen: { flex: 1, backgroundColor: colors.canvas, padding: 16, gap: 16 },
});

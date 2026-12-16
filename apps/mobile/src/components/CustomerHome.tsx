import { LoadState } from "../ui/LoadState";
import { BrandArt, ServiceTileArt } from "./BrandArt";
import { router } from "expo-router";
import { useState } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "react-native-safe-area-context";

import { customerBookingEntry } from "../customer-booking-entry";
import { ErrorText } from "../ui/Forms";
import { useStore } from "../store";
import { Chip, Card, Button, ListRow, SectionTitle, Screen, Title } from "../ui";
import { colors, fonts, shadow } from "../ui/theme";
import { RouteStops } from "./RouteStops";
import { canPickOnMap, Map } from "./Map";
import { MapAddressPrompt } from "./MapAddressPrompt";
import type { MapPoint } from "../data";

const choices = ["errand", "ride", "delivery", "truck"] as const;

export function CustomerHome() {
  const {
    home,
    stops,
    setStops,
    nearbyRunners,
    services,
    selectedService,
    selectService,
    places,
    notices,
    saved,
    plans,
    locationState,
    jobs,
    user,
    account,
  } = useStore();
  const { height, fontScale } = useWindowDimensions();
  const service = selectedService ?? "ride";
  const [showStopError, setShowStopError] = useState(false);
  const entry = customerBookingEntry(service, stops);
  const [pin, setPin] = useState<"pickup" | "destination">(stops.pickup ? "destination" : "pickup");
  const [stopRevision, resetSearch] = useState(0);
  const [mapPoint, setMapPoint] = useState<MapPoint | null>(null);
  const unread = notices.data.filter((notice) => !notice.read_at).length;
  const bookings = jobs.filter(
    (job) =>
      job.customer === user.email &&
      !job.batch &&
      job.status !== "completed" &&
      job.status !== "cancelled",
  );
  const isScheduled = (job: (typeof bookings)[number]) =>
    job.status === "pending" && !!job.scheduledAt && job.scheduledAt > Date.now();
  const active = bookings.find((job) => !isScheduled(job)) ?? bookings[0];
  function pickPlace(place: NonNullable<typeof stops.pickup>) {
    setStops({ ...stops, [pin]: place });
    setPin("destination");
    resetSearch((revision) => revision + 1);
    Keyboard.dismiss();
  }
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: colors.canvas }}
    >
      <Screen>
        <View style={styles.header}>
          <View style={styles.identity}>
            <BrandArt name="logo" size={48} />
            <View style={{ flexShrink: 1 }}>
              <Title>Lotto Runners</Title>
              <Text style={styles.caption}>
                {account.configured ? "Windhoek" : "Windhoek · Customer demo"}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={"Notifications, " + unread + " unread"}
            style={styles.bell}
            onPress={() => router.push("/notifications")}
          >
            <Ionicons name="notifications-outline" size={22} color={colors.ink} />
            {unread > 0 && <View style={styles.unread} />}
          </Pressable>
        </View>
        {active && (
          <ListRow
            icon="navigate-outline"
            title={isScheduled(active) ? "Scheduled booking" : "Track your booking"}
            subtitle={active.to}
            onPress={() =>
              router.push({
                pathname: isScheduled(active)
                  ? "/customer/scheduled-booking"
                  : "/customer/live-job-tracking",
                params: { id: active.id },
              })
            }
          />
        )}
        <View style={styles.map}>
          <Map
            height={Math.min(280, Math.max(192, height * 0.3))}
            center={stops.pickup?.point ?? home.point}
            destination={stops.destination?.point}
            runners={nearbyRunners}
            onPick={setMapPoint}
          />
          {canPickOnMap && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={"Map taps set " + pin + ". Switch stop."}
              style={styles.mapControl}
              onPress={() => setPin(pin === "pickup" ? "destination" : "pickup")}
            >
              <Ionicons name="pin-outline" size={16} color={colors.primary} />
              <Text style={styles.controlText}>
                {pin === "pickup" ? "Pin pickup" : "Pin destination"}
              </Text>
              <Ionicons name="swap-vertical" size={16} color={colors.body} />
            </Pressable>
          )}
        </View>
        <MapAddressPrompt
          point={mapPoint}
          onCancel={() => setMapPoint(null)}
          onChoose={(stop) => {
            pickPlace(stop);
            setMapPoint(null);
          }}
        />
        <View style={styles.booking}>
          <Card variant="booking">
            <Text accessibilityRole="header" style={styles.display}>
              Where to?
            </Text>
            <RouteStops key={stopRevision} stops={stops} onChange={setStops} onFocusStop={setPin} />
            <View style={styles.services}>
              {choices.map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: item === service }}
                  accessibilityLabel={services[item].label}
                  style={[
                    styles.service,
                    fontScale > 1.25 && { flexBasis: "40%" },
                    item === service && styles.selected,
                  ]}
                  onPress={() => selectService(item)}
                >
                  <ServiceTileArt service={item} />
                  <Text
                    style={[
                      styles.serviceLabel,
                      item === service && { color: colors.primaryPressed },
                    ]}
                  >
                    {services[item].label}
                  </Text>
                </Pressable>
              ))}
            </View>
            {showStopError && entry.error && <ErrorText message={entry.error} />}
            <Button
              forward
              label="See prices"
              onPress={() => {
                if (!entry.path) {
                  setShowStopError(true);
                  setPin(stops.pickup ? "destination" : "pickup");
                  return;
                }
                setShowStopError(false);
                selectService(service);
                router.push(entry.path);
              }}
            />
          </Card>
        </View>
        <LoadState state={locationState} />
        <View style={styles.header}>
          <SectionTitle>Saved places</SectionTitle>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Manage saved places"
            style={styles.manage}
            onPress={() => router.push("/customer/saved-addresses")}
          >
            <Text style={styles.link}>Manage</Text>
          </Pressable>
        </View>
        <LoadState state={saved} empty={!places.length && "No saved places yet."}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {places.map((place) => (
              <Chip
                key={place.id}
                icon="location-outline"
                label={place.nickname}
                onPress={() => pickPlace(place)}
              />
            ))}
          </ScrollView>
        </LoadState>
        <LoadState
          state={plans}
          empty={!plans.data.length && "No subscription packages available."}
        >
          <Card variant="promo">
            <View style={styles.promo}>
              <View style={{ flex: 1 }}>
                <Title light>
                  {plans.data
                    .filter((p) => ["family", "pensioner"].includes(p.id.toLowerCase()))
                    .map((p) => p.title)
                    .join(" & ") || "Subscription packages"}
                </Title>
              </View>
              <BrandArt name="pensioner" size={80} />
            </View>
            <Button
              variant="secondary"
              label="Explore plans"
              onPress={() => router.push("/customer/subscription-packages")}
            />
          </Card>
        </LoadState>
      </Screen>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  header: { flexDirection: "row", gap: 12, alignItems: "center", justifyContent: "space-between" },
  identity: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  caption: { fontFamily: fonts.medium, fontSize: 12, color: colors.body },
  bell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  unread: {
    position: "absolute",
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  map: { marginHorizontal: -16 },
  mapControl: {
    position: "absolute",
    top: 12,
    left: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: colors.canvas,
    ...shadow,
  },
  controlText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  booking: { marginTop: -32 },
  display: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 40, color: colors.ink },
  services: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginVertical: 4 },
  service: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.soft,
    borderRadius: 16,
    backgroundColor: colors.soft,
  },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  serviceLabel: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.ink,
    textAlign: "center",
  },
  manage: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
  link: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  promo: { flexDirection: "row", alignItems: "center", gap: 12 },
});

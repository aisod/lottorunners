import { ErrorText, useAction } from "../ui/Forms";
import { LoadState } from "../ui/LoadState";
import { useState } from "react";
import { Keyboard, StyleSheet, Text, TextInput, View } from "react-native";
import type { Stop, Stops } from "../data";
import { Map } from "./Map";
import { useStore } from "../store";
import { Body, Button, ListRow } from "../ui";
import { colors, fonts } from "../ui/theme";
export function RouteStops({
  stops,
  onChange,
  onFocusStop,
  pickupLabel = "Pick up",
  destinationLabel = "Destination",
}: {
  stops: Stops;
  onChange: (value: Stops) => void;
  onFocusStop?: (key: keyof Stops) => void;
  pickupLabel?: string;
  destinationLabel?: string;
}) {
  const { saved, home, currentPickup, setStops } = useStore();
  const [active, setActive] = useState<keyof Stops | null>(null);
  const [query, setQuery] = useState("");
  const [showMap, setShowMap] = useState(false);
  const gps = useAction(async () => {
    const pickup = await currentPickup();
    setStops((previous) => ({ ...previous, pickup }));
    onFocusStop?.("destination");
    setActive(null);
    setShowMap(false);
    Keyboard.dismiss();
  }, "Could not find your location. Choose your pickup on the map.");
  function choose(stop: Stop) {
    if (!active) return;
    onChange({ ...stops, [active]: stop });
    if (active === "pickup") onFocusStop?.("destination");
    setActive(null);
    setShowMap(false);
    Keyboard.dismiss();
  }
  const matches = saved.data.filter((p) =>
    (p.nickname + " " + p.label).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <View style={styles.group}>
      <View style={styles.stops}>
        <View pointerEvents="none" style={styles.rail}>
          <View style={styles.pickup} />
          <View style={styles.line} />
          <View style={styles.dropoff} />
        </View>
        <View style={styles.fields}>
          {(["pickup", "destination"] as const).map((key) => (
            <View key={key} style={[styles.stop, key === "pickup" && styles.divider]}>
              <Text style={styles.caption}>
                {key === "pickup" ? pickupLabel : destinationLabel}
              </Text>
              <TextInput
                accessibilityLabel={key === "pickup" ? pickupLabel : destinationLabel}
                style={styles.input}
                placeholderTextColor={colors.body}
                underlineColorAndroid="transparent"
                placeholder={key === "pickup" ? "Where from?" : "Where to?"}
                value={active === key ? query : (stops[key]?.label ?? "")}
                onFocus={() => {
                  onFocusStop?.(key);
                  setActive(key);
                  setShowMap(false);
                  setQuery(stops[key]?.label ?? "");
                }}
                selectTextOnFocus
                onChangeText={(text) => {
                  setQuery(text);
                  onChange({ ...stops, [key]: null });
                }}
              />
            </View>
          ))}
        </View>
      </View>
      <Button
        variant="subtle"
        disabled={gps.busy}
        label={gps.busy ? "Finding pickup…" : "Use current location for pickup"}
        onPress={gps.run}
      />
      <ErrorText message={gps.error} />
      {active && (
        <View style={styles.group}>
          <LoadState
            state={saved}
            empty={!matches.length && "No matching saved places. Choose a point on the map."}
          >
            {matches.map((place) => (
              <ListRow
                key={place.id}
                icon="location-outline"
                title={place.nickname}
                subtitle={place.label}
                onPress={() => choose(place)}
              />
            ))}
          </LoadState>
          {!onFocusStop && (
            <>
              <Button
                variant="subtle"
                label={showMap ? "Hide map" : "Choose on map"}
                onPress={() => {
                  Keyboard.dismiss();
                  setShowMap(!showMap);
                }}
              />
              {showMap && (
                <>
                  <Body muted>
                    Tap the map to set the {active === "pickup" ? "pickup" : "destination"}.
                  </Body>
                  <Map
                    height={208}
                    center={stops[active]?.point ?? stops.pickup?.point ?? home.point}
                    runners={[]}
                    onPick={(point) =>
                      choose({
                        label: point.lat.toFixed(5) + ", " + point.lng.toFixed(5),
                        point,
                      })
                    }
                  />
                </>
              )}
            </>
          )}
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  group: { gap: 4 },
  stops: {
    flexDirection: "row",
    backgroundColor: colors.softer,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  rail: { width: 12, marginRight: 12, alignItems: "center", paddingVertical: 22 },
  pickup: { width: 10, height: 10, borderRadius: 5, borderWidth: 3, borderColor: colors.primary },
  line: { flex: 1, width: 2, backgroundColor: colors.hairline },
  dropoff: { width: 10, height: 10, backgroundColor: colors.ink, borderRadius: 2 },
  fields: { flex: 1 },
  stop: { paddingTop: 8, minHeight: 54, justifyContent: "center" },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  caption: { color: colors.body, fontFamily: fonts.medium, fontSize: 12 },
  input: {
    flexGrow: 1,
    padding: 0,
    paddingBottom: 6,
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.ink,
  },
});

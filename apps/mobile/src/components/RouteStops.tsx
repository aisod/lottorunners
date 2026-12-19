import Ionicons from "@expo/vector-icons/Ionicons";
import { ErrorText, useAction } from "../ui/Forms";
import { ScreenScrollContext } from "../ui/scroll-context";
import { LoadState } from "../ui/LoadState";
import { useContext, useEffect, useRef, useState } from "react";
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { MapPoint, Stop, Stops } from "../data";
import { MapAddressPrompt } from "./MapAddressPrompt";
import { canPickOnMap, Map } from "./Map";
import { useStore } from "../store";
import { Body, Button, ListRow } from "../ui";
import { colors, fonts } from "../ui/theme";
import { localEndpoint } from "../supabase";

const api = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
type Prediction = { label: string; placeId: string };

function AddressMatches({
  query,
  choose,
  onShown,
}: {
  query: string;
  choose: (stop: Stop) => void;
  onShown: () => void;
}) {
  const { account } = useStore();
  const session = account.session;
  const [matches, setMatches] = useState<Prediction[]>([]);
  const [message, setMessage] = useState("Searching…");
  const current = useRef<AbortController | null>(null);

  async function request(path: "autocomplete" | "place", body: object) {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      if (!session || !api || !(/^https:\/\//i.test(api) || (__DEV__ && localEndpoint(api)))) {
        throw new Error();
      }
      const response = await fetch(api + "/api/maps/" + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session.access_token,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (current.current !== controller) return;
      if (path === "autocomplete") {
        setMatches(data.suggestions);
        setMessage(data.suggestions.length ? "" : "No matching addresses.");
      } else {
        choose({ label: data.label, point: data.coord });
      }
    } catch {
      if (current.current === controller)
        setMessage(
          canPickOnMap
            ? "Address search unavailable. Try a saved place or choose on the map."
            : "Address search unavailable. Try a saved place.",
        );
    } finally {
      clearTimeout(timeout);
    }
  }

  // The results sit below the field, under the keyboard, so bring them into view when they arrive.
  useEffect(() => {
    if (matches.length) onShown();
  }, [matches]);

  useEffect(() => {
    const timer = setTimeout(() => void request("autocomplete", { query }), 350);
    return () => {
      clearTimeout(timer);
      current.current?.abort();
      current.current = null;
    };
  }, [query, session]);

  return (
    <View>
      {!!message && <Body muted>{message}</Body>}
      {matches.map((match) => (
        <ListRow
          key={match.placeId}
          icon="location-outline"
          title={match.label}
          onPress={() => {
            setMessage("Finding address…");
            void request("place", { placeId: match.placeId });
          }}
        />
      ))}
      {!!matches.length && <Body muted>Google Maps</Body>}
    </View>
  );
}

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
  const [mapPoint, setMapPoint] = useState<MapPoint | null>(null);
  const scrollToView = useContext(ScreenScrollContext);
  const results = useRef<View>(null);
  const gps = useAction(
    async () => {
      const pickup = await currentPickup();
      setStops((previous) => ({ ...previous, pickup }));
      onFocusStop?.("destination");
      setActive(null);
      setShowMap(false);
      Keyboard.dismiss();
    },
    canPickOnMap
      ? "Could not find your location. Choose your pickup on the map."
      : "Could not find your location. Search for your pickup or choose a saved place.",
  );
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
      <MapAddressPrompt
        point={mapPoint}
        onCancel={() => setMapPoint(null)}
        onChoose={(stop) => {
          choose(stop);
          setMapPoint(null);
        }}
      />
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
              <View style={styles.inputRow}>
                <TextInput
                  maxLength={200}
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
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    key === "pickup" ? "Use current location for pickup" : "Clear destination"
                  }
                  disabled={key === "pickup" && gps.busy}
                  onPress={() => {
                    if (key === "pickup") gps.run();
                    else {
                      onChange({ ...stops, destination: null });
                      if (active === "destination") setQuery("");
                    }
                  }}
                >
                  <Ionicons
                    name={key === "pickup" ? "locate-outline" : "close"}
                    size={22}
                    color={colors.body}
                  />
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      </View>
      <ErrorText message={gps.error} />
      {active && (
        <View ref={results} style={styles.group}>
          {api && query.trim().length >= 3 && (
            <AddressMatches
              key={active + query}
              query={query.trim()}
              choose={choose}
              onShown={() => scrollToView?.(results.current)}
            />
          )}
          <LoadState
            state={saved}
            empty={
              !matches.length &&
              !api &&
              (canPickOnMap
                ? "No matching saved places. Choose a point on the map."
                : "No matching saved places.")
            }
          >
            {matches.map((place) => (
              <ListRow
                key={place.id}
                icon="location-outline"
                title={place.nickname}
                subtitle={
                  place.nickname.trim().toLowerCase() === place.label.trim().toLowerCase()
                    ? undefined
                    : place.label
                }
                onPress={() => choose(place)}
              />
            ))}
          </LoadState>
          {canPickOnMap && (
            <>
              <Button
                variant="subtle"
                label={
                  showMap
                    ? "Hide map"
                    : active === "pickup"
                      ? "Choose pickup on map"
                      : "Choose destination on map"
                }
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
                    onPick={setMapPoint}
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
    borderRadius: 16,
  },
  rail: { width: 12, marginRight: 12, alignItems: "center", paddingVertical: 22 },
  pickup: { width: 10, height: 10, borderRadius: 5, borderWidth: 3, borderColor: colors.primary },
  line: { flex: 1, width: 2, backgroundColor: colors.hairline },
  dropoff: { width: 10, height: 10, backgroundColor: colors.ink, borderRadius: 2 },
  fields: { flex: 1 },
  stop: { paddingTop: 8, minHeight: 54, justifyContent: "center" },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  caption: { color: colors.body, fontFamily: fonts.medium, fontSize: 12 },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: {
    flex: 1,
    padding: 0,
    paddingBottom: 6,
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.ink,
  },
});

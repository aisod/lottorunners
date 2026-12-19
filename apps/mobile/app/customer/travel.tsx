import { usePrompt } from "../../src/ui/feedback/Prompt";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ProductCheckout, windhoekTime } from "../../src/components/ProductCheckout";
import { useStore } from "../../src/store";
import { db } from "../../src/supabase";
import { Body, Button, Card, Title } from "../../src/ui";
import { ErrorText, Field, Page, useAction } from "../../src/ui/Forms";
import { useResource } from "../../src/workspace-data";

type Departure = {
  id: string;
  origin: string;
  destination: string;
  departure_at: string;
  fare_nad: number;
  seat_count: number;
};
type Route = {
  id: string;
  origin: string;
  destination: string;
  term_days: number;
  fare_nad: number;
};
type Contract = {
  id: string;
  route_id: string;
  route_snapshot: Route;
  weekdays: number[];
  departure_time: string;
  starts_on: string;
  ends_before: string;
  status: "active" | "paused" | "cancelled";
};
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function Travel() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  return kind === "contract" ? <Contracts /> : <Departures />;
}

function Departures() {
  const { account } = useStore();
  const load = useResource(account.profile, loadDepartures, () => []);
  const departures = load.data;
  const [selected, setSelected] = useState("");
  const [quantity, setQuantity] = useState("1");
  const seats = Number(quantity);
  return (
    <Page title="Bus seats">
      <ErrorText message={load.error} />
      <ProductCheckout kind="bus" onChange={load.retry}>
        {(start, busy) => (
          <>
            {!load.loading && !departures.length && <Body>No upcoming bus departures.</Body>}
            {departures.map((departure) => (
              <Card key={departure.id}>
                <Title>
                  {departure.origin} to {departure.destination}
                </Title>
                <Body>
                  {windhoekTime(departure.departure_at)} · N${" "}
                  {Number(departure.fare_nad).toFixed(2)} per seat
                </Body>
                {selected === departure.id ? (
                  <>
                    <Field
                      label="Number of seats"
                      value={quantity}
                      onChangeText={setQuantity}
                      keyboardType="number-pad"
                      maxLength={3}
                    />
                    <Body>Checkout holds your seats for 15 minutes.</Body>
                    <Button
                      label="Reserve and pay"
                      disabled={
                        busy ||
                        !Number.isInteger(seats) ||
                        seats < 1 ||
                        seats > departure.seat_count
                      }
                      onPress={() => start({ kind: "bus", item: departure.id, quantity: seats })}
                    />
                  </>
                ) : (
                  <Button
                    label="Choose departure"
                    variant="secondary"
                    onPress={() => {
                      setSelected(departure.id);
                      setQuantity("1");
                    }}
                  />
                )}
              </Card>
            ))}
          </>
        )}
      </ProductCheckout>
    </Page>
  );
}

function Contracts() {
  const { prompt, promptView } = usePrompt();
  const { account } = useStore();
  const load = useResource(account.profile, loadContracts, () => ({ routes: [], contracts: [] }));
  const { routes, contracts } = load.data;
  const [route, setRoute] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [time, setTime] = useState("07:00");
  const change = useAction(async (id: string, status: Contract["status"]) => {
    const result = await db?.rpc("set_ride_contract_status", { p_id: id, p_status: status });
    if (!result || result.error) throw Error("Contract update failed.");
    await load.retry();
  }, "Could not update the contract.");
  return (
    <Page title="Recurring rides">
      {promptView}
      <Body>Choose a prepaid term and travel days. Times are in Windhoek.</Body>
      <ErrorText message={load.error || change.error} />
      <ProductCheckout kind="contract" onChange={load.retry}>
        {(start, busy) => (
          <>
            {!load.loading && !routes.length && <Body>No contract routes available.</Body>}
            {routes.map((item) => (
              <Card key={item.id}>
                <Title>
                  {item.origin} to {item.destination}
                </Title>
                <Body>
                  {item.term_days} days · N$ {Number(item.fare_nad).toFixed(2)}
                </Body>
                {route === item.id ? (
                  <>
                    {weekdays.map((label, index) => {
                      const day = index + 1;
                      return (
                        <Button
                          key={day}
                          label={label + (days.includes(day) ? " selected" : "")}
                          variant={days.includes(day) ? "primary" : "secondary"}
                          onPress={() =>
                            setDays((selected) =>
                              selected.includes(day)
                                ? selected.filter((d) => d !== day)
                                : [...selected, day].sort(),
                            )
                          }
                        />
                      );
                    })}
                    <Field
                      label="Departure time (24-hour HH:MM)"
                      value={time}
                      onChangeText={setTime}
                      maxLength={5}
                    />
                    <Button
                      label="Pay for this term"
                      disabled={busy || !days.length || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)}
                      onPress={() =>
                        start({ kind: "contract", item: item.id, weekdays: days, time })
                      }
                    />
                  </>
                ) : (
                  <Button
                    label="Choose route"
                    variant="secondary"
                    onPress={() => setRoute(item.id)}
                  />
                )}
              </Card>
            ))}
            {!!contracts.length && <Title>My ride contracts</Title>}
            {contracts.map((contract) => (
              <Card key={contract.id}>
                <Title>
                  {contract.route_snapshot.origin} to {contract.route_snapshot.destination}
                </Title>
                <Body>
                  {contract.starts_on} until {contract.ends_before} (end date excluded)
                </Body>
                <Body>
                  {contract.weekdays.map((day) => weekdays[day - 1]).join(", ")} ·{" "}
                  {contract.departure_time.slice(0, 5)} · {contract.status}
                </Body>
                {contract.status !== "cancelled" && (
                  <>
                    <Button
                      label={
                        contract.status === "active" ? "Pause future rides" : "Resume future rides"
                      }
                      variant="secondary"
                      disabled={change.busy}
                      onPress={() =>
                        change.run(contract.id, contract.status === "active" ? "paused" : "active")
                      }
                    />
                    <Button
                      label="Cancel future rides"
                      variant="subtle"
                      disabled={change.busy}
                      onPress={() =>
                        prompt(
                          "Cancel recurring rides?",
                          "Rides that have not started will be cancelled and marked eligible for refund review.",
                          [
                            { text: "Keep contract", style: "cancel" },
                            {
                              text: "Cancel contract",
                              style: "destructive",
                              onPress: () => change.run(contract.id, "cancelled"),
                            },
                          ],
                        )
                      }
                    />
                    {routes.some((item) => item.id === contract.route_id) && (
                      <Button
                        label="Renew with a new term"
                        disabled={busy}
                        onPress={() =>
                          start({
                            kind: "contract",
                            item: contract.route_id,
                            weekdays: contract.weekdays,
                            time: contract.departure_time,
                            renewedFrom: contract.id,
                          })
                        }
                      />
                    )}
                  </>
                )}
              </Card>
            ))}
          </>
        )}
      </ProductCheckout>
    </Page>
  );
}

async function loadDepartures(client: NonNullable<typeof db>): Promise<Departure[]> {
  const result = await client
    .from("bus_departures")
    .select("*")
    .eq("published", true)
    .order("departure_at")
    .limit(60);
  if (!result.data) throw Error("Departures unavailable.");
  return result.data;
}

async function loadContracts(
  client: NonNullable<typeof db>,
): Promise<{ routes: Route[]; contracts: Contract[] }> {
  const [available, mine] = await Promise.all([
    client.from("contract_routes").select("*").eq("published", true).limit(60),
    client.from("ride_contracts").select("*").order("ends_before", { ascending: false }).limit(60),
  ]);
  if (!available.data || !mine.data) throw Error("Contracts unavailable.");
  return { routes: available.data, contracts: mine.data };
}

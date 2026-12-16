import { EmptyState } from "../../src/ui";
import { LoadState } from "../../src/ui/LoadState";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";
import { useBusinessReport } from "../../src/business";
import { Map } from "../../src/components/Map";
export default function BusinessDashboard() {
  const s = useStore();
  const r = useBusinessReport();
  const active = r.active.find((j) => j.runner);
  return (
    <Page title="Business dashboard">
      {s.company.company ? <Body>{s.company.company}</Body> : null}
      <Button label="New dispatch" onPress={() => router.push("/business/bulk-request")} />
      <Card>
        <Body>Monthly dispatch estimates · N$ {r.mtdSpend.toFixed(2)}</Body>
        <Body>Active jobs · {r.active.length}</Body>
        <Body>Total dispatches · {r.dispatches.length}</Body>
      </Card>
      <Title>Live runner tracking</Title>
      {active ? (
        <>
          <Map
            center={active.stops?.pickup?.point ?? s.home.point}
            runners={s.locationFor(active.id, active.runner, active.acceptedAt ?? active.createdAt)}
          />
          <LoadState state={s.locationState} />
          <Body>
            {s.account.configured
              ? s.locationFor(active.id, active.runner, active.acceptedAt ?? active.createdAt).length
                ? "Last reported location"
                : "Location unavailable"
              : "Demo location"}{" "}
            · {active.batch} · {active.runnerName ?? active.runner}
          </Body>
        </>
      ) : (
        <Body>No runner assigned to an active dispatch.</Body>
      )}
      <Title>Corporate dispatches</Title>
      {!r.dispatches.length && <EmptyState message="No business jobs yet." />}
      {r.dispatches.slice(0, 12).map((j) => (
        <Card key={j.id}>
          <Title>{j.batch}</Title>
          <Body>
            {j.from} → {j.to}
          </Body>
          <Body>
            {s.statusLabels[j.status]} · N$ {j.fareNad.toFixed(2)}
          </Body>
          <Button
            variant="secondary"
            label="View dispatch"
            onPress={() => router.push({ pathname: "/business/dispatch-detail", params: { id: j.id } })}
          />
        </Card>
      ))}
      {[
        ["Invoicing & payments", "invoicing"],
        ["Runner partners", "team"],
        ["Permissions", "permissions"],
        ["Business profile", "settings"],
        ["Spending analytics", "spending-analytics"],
      ].map(([label, path]) => (
        <Choice key={path} label={label} onPress={() => router.push(`/business/${path}`)} />
      ))}
    </Page>
  );
}

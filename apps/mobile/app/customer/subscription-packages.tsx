import { LoadState } from "../../src/ui/LoadState";
import { useStore } from "../../src/store";
import { Page } from "../../src/ui/Forms";
import { Title, Body, Card } from "../../src/ui";

export default function Packages() {
  const s = useStore();
  return (
    <Page title="Subscription packages">
      <LoadState state={s.plans} empty={!s.packages.length && "No active packages."}>
        {s.packages.map((p) => (
          <Card key={p.id}>
            <Title>{p.title}</Title>
            <Body>{p.perks}</Body>
            <Body>
              N$ {p.price.toFixed(2)} / {p.period}
            </Body>
          </Card>
        ))}
      </LoadState>
      {!!s.packages.length && (
        <Body muted>Plans are available to browse. Purchases are unavailable.</Body>
      )}
    </Page>
  );
}

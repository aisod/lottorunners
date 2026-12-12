import { useState } from "react";
import { Page, Choice } from "../../src/ui/Forms";
import { Title, Body, Card } from "../../src/ui";
import { useBusinessReport } from "../../src/business";
export default function Permissions() {
  const r = useBusinessReport();
  const [matrix, setMatrix] = useState<Record<string, boolean[]>>({
    Fleet: [true, true, false, false],
    Finance: [false, true, true, false],
    Analyst: [false, true, false, false],
  });
  return (
    <Page title="Permissions (coming soon)">
      <Body>
        Access preview · Permission toggles are placeholders. {r.dispatches.length} dispatches.
        Access is determined by the signed-in account.
      </Body>
      {Object.entries(matrix).map(([role, values]) => (
        <Card key={role}>
          <Title>{role}</Title>
          <Body>
            {role === "Fleet"
              ? "Dispatch team"
              : role === "Finance"
                ? "Billing owners"
                : "Reporting only"}
          </Body>
          {[
            "Create bulk requests",
            "View spending analytics",
            "Manage invoicing & payments",
            "Manage team & permissions",
          ].map((label, i) => (
            <Choice
              key={label}
              label={label}
              selected={values[i]}
              onPress={() =>
                setMatrix((m) => ({ ...m, [role]: m[role].map((v, n) => (n === i ? !v : v)) }))
              }
            />
          ))}
        </Card>
      ))}
    </Page>
  );
}

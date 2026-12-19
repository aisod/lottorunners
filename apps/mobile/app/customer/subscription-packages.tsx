import { useOnlinePaymentsEnabled } from "../../src/pricing";
import { usePrompt } from "../../src/ui/feedback/Prompt";
import { useState } from "react";
import { ProductCheckout, windhoekTime } from "../../src/components/ProductCheckout";
import { LoadState } from "../../src/ui/LoadState";
import { useStore } from "../../src/store";
import { db } from "../../src/supabase";
import { ErrorText, Field, Page, useAction } from "../../src/ui/Forms";
import { Title, Body, Button, Card } from "../../src/ui";
import { useResource } from "../../src/workspace-data";

type Entitlement = {
  id: string;
  service: string;
  expires_at: string;
  units: number;
  member_limit: number;
  owned: boolean;
};

async function loadEntitlements(client: NonNullable<typeof db>): Promise<Entitlement[]> {
  const result = await client.rpc("my_package_entitlements");
  if (!result.data) throw Error("Package benefits unavailable.");
  return result.data;
}

export default function Packages() {
  const { prompt, promptView } = usePrompt();
  const s = useStore();
  const onlinePaymentsEnabled = useOnlinePaymentsEnabled(s.user.email);
  const benefits = useResource(s.account.profile, loadEntitlements, () => []);
  const [member, setMember] = useState("");
  const [expanded, setExpanded] = useState("");
  const apply = useAction(async (entitlement: string, job: string) => {
    const result = await db?.rpc("use_package_booking", { p_id: entitlement, p_job: job });
    if (!result || result.error) throw Error("This booking cannot use the selected package.");
    await benefits.retry();
    prompt("Package applied", "This booking is covered by your package.");
  }, "Could not apply the package.");
  const addMember = useAction(async (entitlement: string) => {
    const result = await db?.rpc("add_package_member", {
      p_id: entitlement,
      p_email: member.trim(),
    });
    if (!result || result.error)
      throw Error("Could not add this member. Check their account email and your member limit.");
    setMember("");
    prompt("Package member added");
  }, "Could not add this member.");
  if (!onlinePaymentsEnabled) return <Page title="Subscription packages"><Body>Packages are unavailable.</Body></Page>;
  return (
    <Page title="Subscription packages">
      {promptView}
      <ProductCheckout kind="package" onChange={benefits.retry}>
        {(start, busy) => (
          <LoadState state={s.plans} empty={!s.packages.length && "No active packages."}>
            {s.packages.map((p) => (
              <Card key={p.id}>
                <Title>{p.title}</Title>
                <Body>{p.perks}</Body>
                <Body>
                  N$ {p.price.toFixed(2)} · {p.termDays ? p.termDays + " days" : p.period}
                </Body>
                {p.termDays && p.coveredService && p.bookings ? (
                  <>
                    <Body>
                      {p.bookings} {p.coveredService} bookings · Up to {p.maxMembers} members
                    </Body>
                    <Button
                      label="Buy this term"
                      disabled={busy}
                      onPress={() => start({ kind: "package", item: p.id })}
                    />
                  </>
                ) : (
                  <Body muted>Purchases are unavailable for this package.</Body>
                )}
              </Card>
            ))}
          </LoadState>
        )}
      </ProductCheckout>
      <Title>My package benefits</Title>
      <ErrorText message={apply.error || addMember.error} />
      <LoadState state={benefits} empty={!benefits.data.length && "No package benefits yet."}>
        {benefits.data.map((benefit) => (
          <Card key={benefit.id}>
            <Title>
              {benefit.units} {benefit.service} bookings remaining
            </Title>
            <Body>Term ends {windhoekTime(benefit.expires_at)}</Body>
            {benefit.units > 0 &&
              s.jobs
                .filter(
                  (job) =>
                    job.status === "pending" &&
                    job.customer === s.user.email &&
                    !job.batch &&
                    job.service === benefit.service &&
                    job.fareNad > 0,
                )
                .slice(0, 20)
                .map((job) => (
                  <Button
                    key={job.id}
                    label={"Cover booking to " + job.to}
                    variant="secondary"
                    disabled={apply.busy}
                    onPress={() =>
                      prompt("Use one package booking?", job.from + " to " + job.to, [
                        { text: "Cancel", style: "cancel" },
                        { text: "Use package", onPress: () => apply.run(benefit.id, job.id) },
                      ])
                    }
                  />
                ))}
            {benefit.units > 0 &&
              benefit.owned &&
              benefit.member_limit > 1 &&
              (expanded === benefit.id ? (
                <>
                  <Field
                    label="Member account email"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={member}
                    onChangeText={setMember}
                  />
                  <Button
                    label="Add member"
                    disabled={!member.trim() || addMember.busy}
                    onPress={() => addMember.run(benefit.id)}
                  />
                </>
              ) : (
                <Button
                  label="Add package member"
                  variant="secondary"
                  onPress={() => {
                    setExpanded(benefit.id);
                    setMember("");
                  }}
                />
              ))}
          </Card>
        ))}
      </LoadState>
    </Page>
  );
}

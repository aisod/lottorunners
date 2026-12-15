import { Linking } from "react-native";
import { router } from "expo-router";
import type { Job } from "../data";
import { useStore } from "../store";
import { Button, Body } from "../ui";
import { ErrorText, useAction } from "../ui/Forms";
export function JobCall({ job }: { job: Job }) {
  const { account, role, user } = useStore();
  const owned = !!account.profile && !["pending", "completed", "cancelled"].includes(job.status);
  const recipient =
    owned && role === "customer" && job.customer === user.email && job.runner
      ? "runner"
      : owned && role === "runner" && job.runner === user.email
        ? "customer"
        : undefined;
  const raw =
    recipient === "runner" ? job.runnerPhone : recipient === "customer" ? job.customerPhone : "";
  const number = typeof raw === "string" ? raw.replace(/[\s().-]/g, "") : "";
  const contact = useAction(async (scheme: "tel:" | "sms:") => {
    await Linking.openURL(scheme + number);
  }, "Could not open the phone app.");
  if (!recipient) return <Body muted>Contact · Not available yet</Body>;
  return (
    <>
      <Button
        variant="secondary"
        label={"Chat with " + recipient}
        onPress={() => router.push({ pathname: "/booking-chat", params: { id: job.id } })}
      />
      {/^\+?\d{6,15}$/.test(number) && (
        <>
          <Button
            variant="secondary"
            label={"Call " + recipient}
            disabled={contact.busy}
            onPress={() => contact.run("tel:")}
          />
          <Button
            variant="subtle"
            label={"Send SMS to " + recipient}
            disabled={contact.busy}
            onPress={() => contact.run("sms:")}
          />
        </>
      )}
      <ErrorText message={contact.error} />
    </>
  );
}

import { usePrompt } from "../ui/feedback/Prompt";
import { toNamibiaE164 } from "../format";

import { router } from "expo-router";
import { useStore } from "../store";
import { Button } from "../ui";
import { useAction, ErrorText } from "../ui/Forms";
import { AccountDeletion } from "./AccountDeletion";

export function AccountActions({
  signOutOnly = false,
  label = "Sign out",
  afterSignOut,
}: { signOutOnly?: boolean; label?: string; afterSignOut?: () => void } = {}) {
  const { account, user } = useStore();
  const { prompt, promptView } = usePrompt();
  const phone = toNamibiaE164(user.phone);
  const linkedPhone = account.session?.user.phone?.replace(/^\+/, "");
  const {
    run: submit,
    busy,
    error,
  } = useAction(async (linkPhone: boolean) => {
    if (linkPhone && phone) {
      await account.linkPhone(phone);
      router.push("/customer/verify");
    } else {
      await account.signOut();
      afterSignOut?.();
    }
  }, "Account request failed.");
  return (
    <>
      {promptView}
      {!signOutOnly &&
        account.configured &&
        !!phone &&
        linkedPhone !== phone.replace(/^\+/, "") && (
          <Button
            label="Verify mobile for phone sign-in"
            disabled={busy}
            onPress={() => submit(true)}
          />
        )}
      {!signOutOnly &&
        account.profile?.roles
          .filter((role) => role !== account.profile?.activeRole)
          .map((role) => (
            <Button
              key={role}
              variant="secondary"
              label={"Switch to " + role}
              disabled={busy}
              onPress={() => {
                account.chooseRole(role);
                router.replace("/");
              }}
            />
          ))}
      <Button
        label={label}
        disabled={busy}
        onPress={() =>
          prompt(label + "?", "This will end the current session on this device.", [
            { text: "Keep session", style: "cancel" },
            { text: label, style: "destructive", onPress: () => submit(false) },
          ])
        }
      />
      <ErrorText message={error} />
      {!signOutOnly && <AccountDeletion />}
    </>
  );
}

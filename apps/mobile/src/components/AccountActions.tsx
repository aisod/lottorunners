import { toNamibiaE164 } from "../format";

import { router } from "expo-router";
import { useStore } from "../store";
import { Button } from "../ui";
import { useAction, ErrorText } from "../ui/Forms";

export function AccountActions({
  signOutOnly = false,
  label = "Sign out",
  afterSignOut,
}: { signOutOnly?: boolean; label?: string; afterSignOut?: () => void } = {}) {
  const { account, user } = useStore();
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
      <Button label={label} disabled={busy} onPress={() => submit(false)} />
      <ErrorText message={error} />
    </>
  );
}

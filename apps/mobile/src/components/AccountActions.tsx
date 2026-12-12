import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../store";
import { Button } from "../ui";
import { ErrorText } from "../ui/Forms";

export function AccountActions() {
  const { account, user } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const phone = user.phone.replace(/\s/g, "");
  const linkedPhone = account.session?.user.phone?.replace(/^\+/, "");
  async function submit(linkPhone: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (linkPhone) {
        await account.linkPhone(phone);
        router.push("/customer/verify");
      } else {
        await account.signOut();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Account request failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {account.configured && !!phone && linkedPhone !== phone.replace(/^\+/, "") && (
        <Button
          label="Verify mobile for phone sign-in"
          disabled={busy}
          onPress={() => submit(true)}
        />
      )}
      <Button label="Sign out" disabled={busy} onPress={() => submit(false)} />
      <ErrorText message={error} />
    </>
  );
}

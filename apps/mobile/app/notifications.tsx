import { useEffect, useState } from "react";
import { alertPermission } from "../src/local-alerts";
import { Page, ErrorText, useAction } from "../src/ui/Forms";
import { ListRow, Body, Button } from "../src/ui";
import { LoadState } from "../src/ui/LoadState";
import { useStore } from "../src/store";

function LocalAlerts() {
  const [permission, setPermission] = useState<Awaited<ReturnType<typeof alertPermission>>>();
  useEffect(() => {
    void alertPermission().then(setPermission);
  }, []);
  async function enable() {
    setPermission(undefined);
    setPermission(await alertPermission(true));
  }
  if (permission === "ask") {
    return (
      <>
        <Body muted>Get job updates while Lotto Runners is open.</Body>
        <Button label="Enable phone alerts" variant="secondary" onPress={enable} />
      </>
    );
  }
  if (permission === "granted")
    return <Body muted>Phone alerts are on while the app is open.</Body>;
  if (permission === "denied") return <Body muted>Alerts are blocked in phone settings.</Body>;
  if (permission === "unavailable") return <Body muted>Phone alerts are unavailable here.</Body>;
  return null;
}

export default function Notifications() {
  const { notices, markRead, role, account } = useStore();
  const entries = account.configured || role === "customer" ? notices.data : [];
  const { run, error, busy } = useAction(markRead, "Could not mark notification as read.");
  return (
    <Page title="Notifications" step={entries.filter((n) => !n.read_at).length + " unread"}>
      {notices.live ? <LocalAlerts /> : <Body muted>Live alerts are off.</Body>}
      <LoadState state={notices} empty={!entries.length && "You’re all caught up."}>
        {entries.map((n) => (
          <ListRow
            key={n.id}
            title={n.title}
            subtitle={n.body}
            value={n.read_at ? "Read" : "Mark read"}
            icon={n.read_at ? "mail-open-outline" : "mail-unread-outline"}
            onPress={n.read_at || busy ? undefined : () => run(n.id)}
          />
        ))}
      </LoadState>
      <ErrorText message={error} />
    </Page>
  );
}

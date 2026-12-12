import { Page, ErrorText, useAction } from "../src/ui/Forms";
import { ListRow, Body } from "../src/ui";
import { LoadState } from "../src/ui/LoadState";
import { useStore } from "../src/store";
export default function Notifications() {
  const { notices, markRead, role, account } = useStore();
  const entries = account.configured || role === "customer" ? notices.data : [];
  const { run, error, busy } = useAction(markRead, "Could not mark notification as read.");
  return (
    <Page title="Notifications">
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
      <Body muted>Push notifications · Not available yet</Body>
      <ErrorText message={error} />
    </Page>
  );
}

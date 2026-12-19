import { usePrompt } from "../ui/feedback/Prompt";
import { deletionStatusMessage } from "../deletion-status";
import { useStore } from "../store";
import { db } from "../supabase";
import { Button, Body, Card, Title } from "../ui";
import { ErrorText, useAction } from "../ui/Forms";
import { useResource } from "../workspace-data";

type Request = { id: string; status: string };

async function loadRequest(client: NonNullable<typeof db>): Promise<Request | null> {
  const result = await client.from("account_deletion_requests").select("id,status").maybeSingle();
  if (result.error) throw Error("Could not load deletion status.");
  return result.data;
}

export function AccountDeletion() {
  const { prompt, promptView } = usePrompt();
  const { account } = useStore();
  const request = useResource(account.profile, loadRequest, () => null);
  const submit = useAction(async () => {
    const result = await db?.rpc("request_account_deletion", { p_confirm: true });
    const row = result?.data?.[0] as Request | undefined;
    if (result?.error || !row) throw Error("Could not request account deletion.");
    request.update(() => row);
  }, "Could not request account deletion.");
  if (!account.session || !account.profile) return null;
  return (
    <Card>
      {promptView}
      <Title>Account deletion</Title>
      {request.data ? (
        <>
          <Body>{deletionStatusMessage(request.data.status)}</Body>
          <Body>Reference {request.data.id}</Body>
          <Button
            label="Refresh request status"
            variant="secondary"
            onPress={() => request.retry()}
            disabled={request.loading}
          />
        </>
      ) : (
        <Button
          label="Request account deletion"
          variant="subtle"
          disabled={submit.busy}
          onPress={() =>
            prompt(
              "Request account deletion?",
              "This starts a request to remove your account and personal data. Open trips or payments may need review first.",
              [
                { text: "Keep account", style: "cancel" },
                { text: "Request deletion", style: "destructive", onPress: () => submit.run() },
              ],
            )
          }
        />
      )}
      <ErrorText message={submit.error || request.error} />
    </Card>
  );
}

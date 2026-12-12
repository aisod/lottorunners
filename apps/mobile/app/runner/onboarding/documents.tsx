import { router } from "expo-router";
import { useStore } from "../../../src/store";
import { PrivatePhoto } from "../../../src/components/PrivatePhoto";
import { documentSlots, evidencePath, runnerPhotoLockMessage } from "../../../src/private-images";
import { Page } from "../../../src/ui/Forms";
import { LoadState } from "../../../src/ui/LoadState";
import { Body, Button } from "../../../src/ui";
export default function Documents() {
  const { account, evidence } = useStore(),
    uid = account.profile?.id;
  const slots = Object.keys(documentSlots) as (keyof typeof documentSlots)[];
  const lockMessage = runnerPhotoLockMessage(account.profile?.runner_status);
  return (
    <Page title="Identity and documents" step="Runner setup · 2 of 6">
      <Body>
        {lockMessage || "Use a clear photo of each document with all four corners visible."}
      </Body>
      <LoadState state={evidence}>
        {slots.map((slot) => {
          const path = uid && evidencePath(uid, slot);
          return (
            <PrivatePhoto
              key={slot}
              slot={slot}
              label={documentSlots[slot]}
              path={path && evidence.paths.includes(path) ? path : undefined}
              onSave={evidence.record}
              readOnly={!!lockMessage}
            />
          );
        })}
      </LoadState>
      <Button
        label="Continue to vehicle details"
        disabled={
          !uid ||
          evidence.loading ||
          !!evidence.error ||
          !slots.every((slot) => evidence.paths.includes(evidencePath(uid, slot)))
        }
        onPress={() => router.push("/runner/onboarding/vehicle")}
      />
    </Page>
  );
}

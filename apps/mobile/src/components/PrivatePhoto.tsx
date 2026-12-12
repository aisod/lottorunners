import { useState } from "react";
import { Image } from "react-native";
import { useStore } from "../store";
import { Body, Button, Card } from "../ui";
import { ErrorText, useAction } from "../ui/Forms";
import { canPreviewPhoto, signedPhoto, pickPrivatePhoto } from "../private-images";

export function PhotoPreview({
  path,
  label,
  assignedCargo = false,
}: {
  path: string;
  label: string;
  assignedCargo?: boolean;
}) {
  const { account } = useStore(),
    uid = account.profile?.id;
  const [view, setView] = useState<{ path: string; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const open = useAction(async () => {
    if (!uid) return;
    setFailed(false);
    setView({ path, url: await signedPhoto(uid, path, assignedCargo) });
  }, "Could not open photo.");
  if (!uid || !canPreviewPhoto(uid, path, assignedCargo)) return null;
  return (
    <>
      {view?.path === path && (
        <Image
          source={{ uri: view.url }}
          accessibilityLabel={label}
          resizeMode="contain"
          style={{ width: "100%", height: 180 }}
          onError={() => {
            setView(null);
            setFailed(true);
          }}
        />
      )}
      <Button
        variant="secondary"
        label={view?.path === path ? "Hide " + label : "View " + label}
        disabled={open.busy}
        onPress={() => (view?.path === path ? setView(null) : open.run())}
      />
      <ErrorText
        message={open.error || (failed ? "Photo could not be displayed. Open it again." : "")}
      />
    </>
  );
}
export function PrivatePhoto({
  label,
  path,
  slot,
  onSave,
  onBusy,
  readOnly = false,
}: {
  label: string;
  path?: string;
  slot: Parameters<typeof pickPrivatePhoto>[1];
  onSave: (path: string) => void;
  onBusy?: (busy: boolean) => void;
  readOnly?: boolean;
}) {
  const uid = useStore().account.profile?.id;
  const [version, setVersion] = useState(0);
  const upload = useAction(async (camera: boolean) => {
    if (!uid) return;
    onBusy?.(true);
    try {
      const stored = await pickPrivatePhoto(uid, slot, camera);
      if (stored) {
        onSave(stored);
        setVersion((n) => n + 1);
      }
    } finally {
      onBusy?.(false);
    }
  }, "Could not select or upload photo.");
  return (
    <Card variant="tinted">
      <Body>{label}</Body>
      {uid ? (
        <>
          {path && <PhotoPreview key={version} path={path} label={label} />}
          {!readOnly && (
            <>
              <Button
                variant="secondary"
                label={
                  upload.busy
                    ? "Opening or saving photo…"
                    : path
                      ? "Choose replacement"
                      : "Choose photo"
                }
                disabled={upload.busy}
                onPress={() => upload.run(false)}
              />
              <Button
                variant="subtle"
                label="Take photo"
                disabled={upload.busy}
                onPress={() => upload.run(true)}
              />
              <ErrorText message={upload.error} />
            </>
          )}
        </>
      ) : (
        <Body muted>Private photos require a signed-in account.</Body>
      )}
    </Card>
  );
}

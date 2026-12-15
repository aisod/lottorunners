import { File, Paths } from "expo-file-system";
import { EncodingType, StorageAccessFramework } from "expo-file-system/legacy";
import { Platform, Share } from "react-native";
import { useStore } from "../store";
import { Body, Button } from "../ui";
import { ErrorText, useAction } from "../ui/Forms";
import { productApiOrigin } from "../supabase";
import { useState } from "react";

export function BillingDownload({
  kind,
  reference,
}: {
  kind: "receipt" | "invoice";
  reference: string;
}) {
  const { account } = useStore();
  const [saved, setSaved] = useState(false);
  const download = useAction(async () => {
    setSaved(false);
    if (!productApiOrigin || !account.session)
      throw Error("PDF downloads are unavailable on this build.");
    const query = new URLSearchParams({ kind, ref: reference });
    const result = await fetch(productApiOrigin + "/api/billing-document?" + query, {
      method: "POST",
      headers: { Authorization: "Bearer " + account.session.access_token },
      redirect: "error",
    });
    if (result.status === 404) throw Error("A verified document is unavailable for this entry.");
    if (!result.ok || result.headers.get("content-type") !== "application/pdf")
      throw Error("Could not download the PDF.");
    const safe = reference.replace(/[^a-zA-Z0-9-]/g, "");
    const file = new File(Paths.cache, kind + "-" + safe + "-" + Date.now() + ".pdf");
    file.create();
    file.write(new Uint8Array(await result.arrayBuffer()));
    if (Platform.OS === "android") {
      const access = await StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (!access.granted) return;
      const target = await StorageAccessFramework.createFileAsync(
        access.directoryUri,
        kind + "-" + safe,
        "application/pdf",
      );
      await StorageAccessFramework.writeAsStringAsync(target, await file.base64(), {
        encoding: EncodingType.Base64,
      });
      setSaved(true);
    } else if (Platform.OS === "ios") {
      await Share.share({
        url: file.uri,
        title: kind === "receipt" ? "Lotto Runners receipt" : "Lotto Runners invoice",
      });
    }
  }, "Could not download the PDF.");

  return (
    <>
      <Button
        label={download.busy ? "Preparing PDF…" : "Download " + kind + " PDF"}
        variant="secondary"
        disabled={download.busy}
        onPress={() => download.run()}
      />
      {saved && <Body>PDF saved to the chosen folder.</Body>}
      <ErrorText message={download.error} />
    </>
  );
}

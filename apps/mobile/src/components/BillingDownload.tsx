import { File, Paths } from "expo-file-system";
import { Modal, Share, View } from "react-native";
import { WebView } from "react-native-webview";
import { ConfirmSheet } from "../ui/feedback/Sheets";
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
  const [uri, setUri] = useState("");
  const [sharing, setSharing] = useState(false);
  const download = useAction(async () => {
    setUri("");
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
    setUri(file.uri);
  }, "Could not download the PDF.");

  return (
    <>
      <Button
        label={download.busy ? "Preparing PDF…" : "Download " + kind + " PDF"}
        variant="secondary"
        disabled={download.busy}
        onPress={() => download.run()}
      />
      <Modal visible={Boolean(uri)} onRequestClose={() => setUri("")}>
        <View style={{ flex: 1, paddingTop: 40 }}>
          <Body>{kind === "receipt" ? "Receipt" : "Invoice"}</Body>
          <Button label="Close" variant="secondary" onPress={() => setUri("")} />
          <Button label="Share" onPress={() => setSharing(true)} />
          {uri ? <WebView source={{ uri }} originWhitelist={["file://*"]} allowFileAccess /> : null}
        </View>
        <ConfirmSheet visible={sharing} title="Share PDF" body="Choose where to share this document." primary={{ label: "Continue", onPress: () => { setSharing(false); void Share.share({ url: uri, title: "Lotto Runners " + kind }); } }} secondary={{ label: "Cancel", onPress: () => setSharing(false) }} onClose={() => setSharing(false)} />
      </Modal>
      <ErrorText message={download.error} />
    </>
  );
}

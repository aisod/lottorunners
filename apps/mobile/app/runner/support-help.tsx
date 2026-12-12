import { useState } from "react";
import { Linking } from "react-native";
import { Page, Choice } from "../../src/ui/Forms";
import { Body } from "../../src/ui";

export default function Support() {
  const [message, setMessage] = useState("");
  return (
    <Page title="Support & Help">
      {[
        ["Call support", "+264610000000"],
        ["Email support", "support@lottoerunners.com"],
        ["Live chat", "Not available in this release"],
      ].map(([label, detail]) => (
        <Choice
          key={label}
          label={label}
          detail={detail}
          onPress={() => {
            if (label === "Live chat") return setMessage("Use phone or email support.");
            Linking.openURL(
              label === "Call support"
                ? "tel:" + detail
                : "mailto:" + detail + "?subject=Lotto%20Runners%20runner%20support",
            ).catch(() => setMessage("Contact app unavailable."));
          }}
        />
      ))}
      <Body>{message}</Body>
    </Page>
  );
}

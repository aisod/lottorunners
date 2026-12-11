import { useState } from "react";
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
          onPress={() => setMessage(label + " placeholder · No support request is sent.")}
        />
      ))}
      <Body>{message}</Body>
    </Page>
  );
}

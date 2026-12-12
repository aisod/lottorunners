import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../../src/store";
import { Page, Choice, ErrorText } from "../../../src/ui/Forms";
import { Button, Title, Body } from "../../../src/ui";

export default function Documents() {
  const s = useStore();
  const [error, setError] = useState("");
  return (
    <Page title="Runner setup">
      <Title>Identity &amp; documents</Title>
      <Body>
        Upload guide · Use a clear profile photo. Show all four document corners and avoid blur and
        glare.
      </Body>
      {[
        ["Profile Photo", "Shown on your runner profile and customer-facing job card"],
        ["National ID", "Front and back required"],
        ["Driver's License", "Must be valid and current"],
        ["Vehicle Insurance", "Policy showing you as a covered driver"],
      ].map(([name, detail]) => (
        <Choice
          key={name}
          label={name}
          detail={
            detail +
            " · " +
            (s.documents.includes(name)
              ? "Mock document selected"
              : "Required · Upload placeholder")
          }
          onPress={() => s.markDocument(name)}
        />
      ))}
      <Body>
        {s.documents.length} of 4 selected for this preview. Document uploads require private
        storage.
      </Body>
      <ErrorText message={error} />
      <Button
        label="Continue to vehicle details"
        onPress={() =>
          s.documents.length === 4
            ? router.push("/runner/onboarding/vehicle")
            : setError("Select all four mock documents to continue.")
        }
      />
    </Page>
  );
}

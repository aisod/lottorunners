import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Choice, Field } from "../../src/ui/Forms";
import { Button, Title, Body, Card } from "../../src/ui";

export default function CustomerProfile() {
  const s = useStore();
  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState(s.user.phone);
  const [message, setMessage] = useState("");
  function save() {
    const digits = phone
      .trim()
      .replace(/\D/g, "")
      .replace(/^(264|0)/, "");
    if (!/^8[156]\d{7}$/.test(digits))
      return setMessage("Enter a valid Namibia mobile number (e.g. 081 123 4567).");
    s.setPhone("+264" + digits);
    setEditing(false);
    setMessage("");
  }
  return (
    <Page title="Profile">
      <Card>
        <Title>{s.user.name}</Title>
        <Body>{s.user.phone}</Body>
        <Body>{s.user.email}</Body>
      </Card>
      <Title>Saved Places</Title>
      {s.places.slice(0, 2).map((place, i) => (
        <Choice
          key={place.label}
          label={i ? "Work" : "Home"}
          detail={place.label}
          onPress={() => router.push("/customer/saved-addresses")}
        />
      ))}
      <Title>Account</Title>
      <Choice
        label="Phone number"
        onPress={() => {
          setPhone(s.user.phone);
          setEditing(true);
          setMessage("");
        }}
      />
      {editing && (
        <Card>
          <Field
            label="Update mobile number"
            keyboardType="phone-pad"
            placeholder="081 123 4567"
            value={phone}
            onChangeText={setPhone}
          />
          <Button label="Save" onPress={save} />
          <Button
            label="Cancel"
            onPress={() => {
              setEditing(false);
              setMessage("");
            }}
          />
        </Card>
      )}
      <Body>Email · {s.user.email}</Body>
      <Choice
        label="Privacy & security"
        onPress={() =>
          setMessage("Privacy and security settings are not available in this release.")
        }
      />
      <Choice
        label="Subscription packages"
        onPress={() => router.push("/customer/subscription-packages")}
      />
      <Choice
        label="Sign out"
        detail="Mock account"
        onPress={() => router.push("/customer/welcome")}
      />
      <Body>{message}</Body>
    </Page>
  );
}

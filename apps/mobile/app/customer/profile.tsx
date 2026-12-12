import { toNamibiaE164 } from "../../src/format";
import { useState } from "react";
import { router } from "expo-router";
import { useStore } from "../../src/store";
import { Page, Field } from "../../src/ui/Forms";
import { Avatar, Button, Title, Body, Card, ListRow } from "../../src/ui";
import { devAutoLogin } from "../../src/dev-session";
import { RoleSwitcher } from "../../src/components/RoleSwitcher";
import { AccountActions } from "../../src/components/AccountActions";

export default function CustomerProfile() {
  const s = useStore();
  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState(s.user.phone);
  const [message, setMessage] = useState("");
  async function save() {
    const mobile = toNamibiaE164(phone);
    if (!mobile) return setMessage("Enter a valid Namibia mobile number (e.g. 081 123 4567).");
    if (!(await s.setPhone(mobile))) return;
    setEditing(false);
    setMessage("");
  }
  return (
    <Page title="Profile">
      <Card variant="tinted">
        <Avatar name={s.user.name} />
        <Title>{s.user.name}</Title>
        <Body>{s.user.email}</Body>
        {!s.account.configured && <Body muted>Offline demo account</Body>}
      </Card>
      <Title>Account</Title>
      <ListRow
        icon="call-outline"
        title="Phone number"
        subtitle={s.user.phone || "Add a mobile number"}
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
      <ListRow
        icon="location-outline"
        title="Saved places"
        onPress={() => router.push("/customer/saved-addresses")}
      />
      <ListRow
        icon="people-outline"
        title="Subscription packages"
        onPress={() => router.push("/customer/subscription-packages")}
      />
      <ListRow icon="help-circle-outline" title="Help" onPress={() => router.push("/help")} />
      <AccountActions />
      {!!message && <Body>{message}</Body>}
      {devAutoLogin && !s.account.configured && s.account.signedIn && <RoleSwitcher />}
    </Page>
  );
}

import { useEffect, useState } from "react";
import { Modal, View } from "react-native";
import type { MapPoint, Stop } from "../data";
import { namedMapStop } from "../map-address";
import { Body, Button, Card, Title } from "../ui";
import { Field } from "../ui/Forms";

export function MapAddressPrompt({
  point,
  onChoose,
  onCancel,
}: {
  point: MapPoint | null;
  onChoose: (stop: Stop) => void;
  onCancel: () => void;
}) {
  const [address, setAddress] = useState("");
  useEffect(() => {
    setAddress("");
  }, [point]);
  const stop = point ? namedMapStop(point, address) : null;
  return (
    <Modal visible={!!point} transparent animationType="slide" onRequestClose={onCancel}>
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          padding: 24,
          backgroundColor: "rgba(0,0,0,0.45)",
        }}
      >
        <Card>
          <Title>Name this location</Title>
          <Body>Enter the address or a landmark for the point you selected.</Body>
          <Field
            label="Address or landmark"
            value={address}
            onChangeText={setAddress}
            maxLength={200}
          />
          <Button
            label="Use this location"
            disabled={!stop}
            onPress={() => {
              if (stop) onChoose(stop);
            }}
          />
          <Button label="Cancel" variant="secondary" onPress={onCancel} />
        </Card>
      </View>
    </Modal>
  );
}

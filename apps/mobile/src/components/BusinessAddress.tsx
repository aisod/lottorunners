import { LoadState } from "../ui/LoadState";
import { useState } from "react";
import { useStore } from "../store";
import { Choice, Field } from "../ui/Forms";
import { View } from "react-native";
export function BusinessAddress({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { places, saved } = useStore();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Field
        label={label}
        value={value}
        onFocus={() => setOpen(true)}
        onChangeText={(v) => {
          onChange(v);
          setOpen(true);
        }}
      />
      {open && (
        <LoadState
          state={saved}
          empty={!places.length && "Save a dispatch address in Business settings."}
        />
      )}
      {open &&
        places
          .filter((p) => p.label.toLowerCase().includes(value.trim().toLowerCase()))
          .map((p) => (
            <Choice
              key={p.id}
              label={p.label}
              onPress={() => {
                onChange(p.label);
                setOpen(false);
              }}
            />
          ))}
    </View>
  );
}

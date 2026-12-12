import { Alert } from "react-native";
import { useStore } from "../store";
import { Button } from "../ui";
import { ErrorText, useAction } from "../ui/Forms";

export function CancelBooking({ id, destination }: { id: string; destination: string }) {
  const { cancelJob } = useStore();
  const { run, busy, error } = useAction(async () => {
    if (!(await cancelJob(id)))
      throw new Error("Could not cancel this booking. Check its status and try again.");
  }, "Could not cancel your booking.");
  return (
    <>
      <Button
        variant="secondary"
        disabled={busy}
        label={busy ? "Cancelling…" : "Cancel booking"}
        onPress={() =>
          Alert.alert("Cancel this booking?", destination, [
            { text: "Keep booking", style: "cancel" },
            { text: "Cancel booking", style: "destructive", onPress: run },
          ])
        }
      />
      <ErrorText message={error} />
    </>
  );
}

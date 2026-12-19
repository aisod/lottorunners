import { useToast } from "../ui/feedback/Toast";
import { usePrompt } from "../ui/feedback/Prompt";
import { useStore } from "../store";
import { Button } from "../ui";
import { ErrorText, useAction } from "../ui/Forms";

export function CancelBooking({ id, destination }: { id: string; destination: string }) {
  const { showToast } = useToast();
  const { prompt, promptView } = usePrompt();
  const { cancelJob } = useStore();
  const { run, busy, error } = useAction(async () => {
    if (!(await cancelJob(id)))
      throw new Error("Could not cancel this booking. Check its status and try again.");
    showToast({ message: "Booking cancelled", kind: "success" });
  }, "Could not cancel your booking.");
  return (
    <>
      {promptView}
      <Button
        variant="secondary"
        disabled={busy}
        label={busy ? "Cancelling…" : "Cancel booking"}
        onPress={() =>
          prompt("Cancel this booking?", destination, [
            { text: "Keep booking", style: "cancel" },
            { text: "Cancel booking", style: "destructive", onPress: run },
          ])
        }
      />
      <ErrorText message={error} />
    </>
  );
}

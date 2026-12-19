import { useState } from "react";
import { ConfirmSheet } from "../ui/feedback/Sheets";
import { Field } from "../ui/Forms";
import { useToast } from "../ui/feedback/Toast";
import { usePrompt } from "../ui/feedback/Prompt";
import { useStore } from "../store";
import { Button } from "../ui";
import { ErrorText, useAction } from "../ui/Forms";

export function CancelBooking({ id, destination }: { id: string; destination: string }) {
  const { showToast } = useToast();
  const { prompt, promptView } = usePrompt();
  const { cancelJob, jobs } = useStore();
  const job = jobs.find((j) => j.id === id);
  const requiresReason = job?.status === "en_route" || job?.status === "arrived";
  const [visible, setVisible] = useState(false);
  const [reason, setReason] = useState("");
  const { run, busy, error } = useAction(async () => {
    if (requiresReason && !reason.trim()) throw new Error("invalid_transition");
    if (!(await cancelJob(id, reason.trim() || undefined)))
      throw new Error("Could not cancel this booking. Check its status and try again.");
    setVisible(false);
    showToast({ message: "Booking cancelled", kind: "success" });
  }, "Could not cancel your booking.");
  return (
    <>
      {promptView}
      <ConfirmSheet visible={visible} title="Cancel this booking?" body="The cancellation policy sets a fee equal to the service base fare, split 33.33% platform and 66.67% runner. The server does not yet apply this fee." onClose={() => setVisible(false)} primary={{ label: "Cancel booking", destructive: true, onPress: () => { if (!busy) void run(); } }} secondary={{ label: "Keep booking", onPress: () => setVisible(false) }}><Field label="Reason" value={reason} onChangeText={setReason} /><ErrorText message={error} /></ConfirmSheet>
      <Button
        variant="secondary"
        disabled={busy}
        label={busy ? "Cancelling…" : "Cancel booking"}
        onPress={() =>
          requiresReason ? setVisible(true) : prompt("Cancel this booking?", destination, [
            { text: "Keep booking", style: "cancel" },
            { text: "Cancel booking", style: "destructive", onPress: run },
          ])
        }
      />
      <ErrorText message={error} />
    </>
  );
}

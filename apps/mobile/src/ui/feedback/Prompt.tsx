import { useState } from "react";
import { ActionSheet, ConfirmSheet } from "./Sheets";
import { useToast } from "./Toast";

export type PromptButton = { text: string; style?: "cancel" | "destructive"; onPress?: () => void };
type PromptState = { title: string; body: string; buttons: PromptButton[] };

export function promptKind(title: string, buttons: PromptButton[]): "toast" | "confirm" | "actions" {
  if (!buttons.length) return "toast";
  return title === "Report message" || title === "Choose a reason" || title === "Emergency help" || buttons.filter((b) => b.style !== "cancel").length > 1 ? "actions" : "confirm";
}

export function usePrompt() {
  const [state, setState] = useState<PromptState | null>(null);
  const { showToast } = useToast();
  function prompt(title: string, body = "", buttons: PromptButton[] = []) {
    if (promptKind(title, buttons) === "toast") {
      showToast({ message: [title, body].filter(Boolean).join(" "), kind: title.startsWith("Could not") ? "error" : "success" });
    } else setState({ title, body, buttons });
  }
  const close = () => setState(null);
  const action = (button: PromptButton) => ({
    label: button.text,
    destructive: button.style === "destructive",
    onPress: () => { close(); button.onPress?.(); },
  });
  const kind = state && promptKind(state.title, state.buttons);
  const primary = state?.buttons.find((b) => b.style !== "cancel");
  const cancel = state?.buttons.find((b) => b.style === "cancel");
  const promptView = state && (kind === "confirm" && primary ? (
    <ConfirmSheet visible title={state.title} body={state.body} primary={action(primary)} secondary={action(cancel ?? { text: "Cancel" })} onClose={close} />
  ) : (
    <ActionSheet visible title={state.title} actions={state.buttons.filter((b) => b.style !== "cancel").map(action)} onClose={close} />
  ));
  return { prompt, promptView };
}

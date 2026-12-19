export type ToastKind = "success" | "info" | "error";

export function toastDuration(kind: ToastKind): number {
  return kind === "error" ? 5000 : 3000;
}

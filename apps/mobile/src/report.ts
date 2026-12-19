export function reportError(error: unknown, context: string): void {
  if (__DEV__) console.error(context, error);
}

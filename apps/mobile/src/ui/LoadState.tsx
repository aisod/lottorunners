import type { ReactNode } from "react";
import { Button, EmptyState, Skeleton } from "./index";
export function LoadState({
  state,
  empty,
  children,
}: {
  state: { loading: boolean; error: string; retry: () => void };
  empty?: string | false;
  children?: ReactNode;
}) {
  if (state.loading) return <Skeleton />;
  if (state.error)
    return (
      <EmptyState
        icon="alert-circle-outline"
        message={state.error}
        action={<Button variant="secondary" label="Retry" onPress={state.retry} />}
      />
    );
  if (empty) return <EmptyState message={empty} />;
  return <>{children}</>;
}

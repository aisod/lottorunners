import { ActivityIndicator, FlatList, type FlatListProps } from "react-native";
import { Button, EmptyState } from "./index";

type Props<T extends { id: string }> = Omit<FlatListProps<T>, "keyExtractor" | "ListEmptyComponent" | "ListFooterComponent"> & {
  emptyMessage: string;
  loadingMore?: boolean;
  loadMoreError?: boolean;
  onRetryMore: () => void;
};

export function List<T extends { id: string }>({ emptyMessage, loadingMore, loadMoreError, onRetryMore, ...props }: Props<T>) {
  return (
    <FlatList
      {...props}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={<EmptyState message={emptyMessage} />}
      ListFooterComponent={loadingMore ? <ActivityIndicator /> : loadMoreError ? <Button label="Couldn't load more ? Retry" onPress={onRetryMore} /> : null}
    />
  );
}


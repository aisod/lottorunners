import { useLocalSearchParams } from "expo-router";
import { useStore } from "./store";
export function useCustomerJob() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const s = useStore();
  return s.jobs.find(
    (j) =>
      !j.batch &&
      j.customer === s.user.email &&
      (id ? j.id === id : !j.scheduledAt && j.status !== "cancelled" && j.status !== "completed"),
  );
}

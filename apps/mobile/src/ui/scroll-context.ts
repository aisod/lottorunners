import { createContext } from "react";
import type { View } from "react-native";

/** Lets a screen's content ask the shared Screen scroll view to bring a block into view. */
export const ScreenScrollContext = createContext<((view: View | null) => void) | null>(null);

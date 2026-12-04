import { useColorScheme as useSystemColorScheme } from "react-native";
import { useThemeStore } from "../store/useThemeStore";

export function useColorScheme(): "light" | "dark" {
  const preference = useThemeStore((state) => state.preference);
  const systemScheme = useSystemColorScheme();

  if (preference === "system") {
    return systemScheme === "dark" ? "dark" : "light";
  }
  return preference;
}

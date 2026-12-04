import { useColorScheme as useSystemColorScheme } from "react-native";
import { resolveEffectiveScheme, useThemeStore } from "../store/useThemeStore";

export function useColorScheme(): "light" | "dark" {
  const preference = useThemeStore((state) => state.preference);
  const systemScheme = useSystemColorScheme();
  return resolveEffectiveScheme(preference, systemScheme);
}

import { useEffect, useState } from "react";
import { useColorScheme as useRNColorScheme } from "react-native";
import { resolveEffectiveScheme, useThemeStore } from "../store/useThemeStore";

/**
 * Mirrors native useColorScheme behavior on Web while remaining SSR-safe.
 */
export function useColorScheme(): "light" | "dark" {
  const preference = useThemeStore((state) => state.preference);
  const systemScheme = useRNColorScheme();
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  if (!hasMounted) {
    return preference === "dark" ? "dark" : "light";
  }

  return resolveEffectiveScheme(preference, systemScheme);
}

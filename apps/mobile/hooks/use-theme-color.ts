import React, { createContext, useContext } from "react";
import { Colors, Shadows, ThemeColors } from "../constants/theme";
import { ThemePreference, useThemeStore } from "../store/useThemeStore";
import { useColorScheme } from "./use-color-scheme";

export interface ThemeContextValue {
  theme: "light" | "dark";
  isDark: boolean;
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => Promise<void>;
  colors: ThemeColors;
  paperShadow: typeof Shadows.paperLight;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ArchivalThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useColorScheme();
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);
  const isDark = theme === "dark";

  const value: ThemeContextValue = {
    theme,
    isDark,
    preference,
    setPreference,
    colors: isDark ? Colors.dark : Colors.light,
    paperShadow: isDark ? Shadows.paperDark : Shadows.paperLight,
  };

  return React.createElement(ThemeContext.Provider, { value }, children);
}

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: keyof typeof Colors.light & keyof typeof Colors.dark,
) {
  const theme = useColorScheme();
  const colorFromProps = props[theme];

  if (colorFromProps) {
    return colorFromProps;
  }
  return Colors[theme][colorName];
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  const fallbackTheme = useColorScheme();
  const fallbackPreference = useThemeStore((s) => s.preference);
  const fallbackSetPreference = useThemeStore((s) => s.setPreference);

  if (ctx) {
    return ctx;
  }

  const isDark = fallbackTheme === "dark";
  return {
    theme: fallbackTheme,
    isDark,
    preference: fallbackPreference,
    setPreference: fallbackSetPreference,
    colors: isDark ? Colors.dark : Colors.light,
    paperShadow: isDark ? Shadows.paperDark : Shadows.paperLight,
  };
}

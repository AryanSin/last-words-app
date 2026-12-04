import { Colors, Shadows, ThemeColors } from "../constants/theme";
import { useThemeStore, ThemePreference } from "../store/useThemeStore";
import { useColorScheme } from "./use-color-scheme";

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

export function useTheme(): {
  theme: "light" | "dark";
  isDark: boolean;
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => Promise<void>;
  colors: ThemeColors;
  paperShadow: typeof Shadows.paperLight;
} {
  const theme = useColorScheme();
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);
  const isDark = theme === "dark";

  return {
    theme,
    isDark,
    preference,
    setPreference,
    colors: isDark ? Colors.dark : Colors.light,
    paperShadow: isDark ? Shadows.paperDark : Shadows.paperLight,
  };
}

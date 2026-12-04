import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SystemUI from "expo-system-ui";
import { Appearance, Platform } from "react-native";
import { create } from "zustand";
import { Colors } from "../constants/theme";

export type ThemePreference = "light" | "dark" | "system";

const THEME_PREF_KEY = "last_words_theme_preference";

interface ThemeState {
  preference: ThemePreference;
  isHydrated: boolean;
  hasUserOverride: boolean;
  setPreference: (pref: ThemePreference) => Promise<void>;
  hydrateTheme: () => Promise<void>;
}

const canUseStorage = (): boolean => {
  if (Platform.OS === "web" && typeof window === "undefined") {
    return false;
  }
  return true;
};

export function resolveEffectiveScheme(
  preference: ThemePreference,
  systemScheme?: "light" | "dark" | null,
): "light" | "dark" {
  if (preference === "system") {
    return systemScheme === "dark" ? "dark" : "light";
  }
  return preference;
}

export function applyResolvedSystemChrome(
  resolvedScheme: "light" | "dark",
  preference: ThemePreference,
): void {
  if (Platform.OS === "web") {
    if (typeof document !== "undefined") {
      document.documentElement.style.colorScheme = resolvedScheme;
      if (document.body) {
        document.body.style.backgroundColor = Colors[resolvedScheme].background;
      }
    }
    return;
  }

  try {
    Appearance.setColorScheme(preference === "system" ? "auto" : preference);
  } catch {
    // Non-fatal on environments without native Appearance override
  }

  try {
    SystemUI.setBackgroundColorAsync(Colors[resolvedScheme].background).catch(() => {});
  } catch {
    // Non-fatal
  }
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  // Default to Warm Ivory Light primary per archival design direction
  preference: "light",
  isHydrated: false,
  hasUserOverride: false,

  setPreference: async (preference: ThemePreference) => {
    set({ preference, hasUserOverride: true });
    if (!canUseStorage()) return;
    try {
      await AsyncStorage.setItem(THEME_PREF_KEY, preference);
    } catch {
      // Non-fatal persistence failure
    }
  },

  hydrateTheme: async () => {
    if (!canUseStorage()) {
      set({ isHydrated: true });
      return;
    }
    try {
      const saved = await AsyncStorage.getItem(THEME_PREF_KEY);
      if (get().hasUserOverride) {
        set({ isHydrated: true });
        return;
      }
      if (saved === "light" || saved === "dark" || saved === "system") {
        set({ preference: saved, isHydrated: true });
      } else {
        set({ isHydrated: true });
      }
    } catch {
      set({ isHydrated: true });
    }
  },
}));

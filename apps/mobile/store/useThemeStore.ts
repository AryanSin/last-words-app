import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { create } from "zustand";

export type ThemePreference = "light" | "dark" | "system";

const THEME_PREF_KEY = "last_words_theme_preference";

interface ThemeState {
  preference: ThemePreference;
  isHydrated: boolean;
  setPreference: (pref: ThemePreference) => Promise<void>;
  hydrateTheme: () => Promise<void>;
}

const canUseStorage = (): boolean => {
  if (Platform.OS === "web" && typeof window === "undefined") {
    return false;
  }
  return true;
};

export const useThemeStore = create<ThemeState>((set) => ({
  // Default to Warm Ivory Light primary per archival design direction
  preference: "light",
  isHydrated: false,

  setPreference: async (preference: ThemePreference) => {
    set({ preference });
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

import { Ionicons } from "@expo/vector-icons";
import {
  DarkTheme as NavDarkTheme,
  DefaultTheme as NavLightTheme,
  ThemeProvider as NavThemeProvider,
} from "@react-navigation/native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import {
  DarkTheme as ExpoDarkTheme,
  DefaultTheme as ExpoLightTheme,
  ThemeProvider as ExpoThemeProvider,
  Stack,
  useRouter,
  useSegments,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import React, { useEffect, useState } from "react";
import { AppState, AppStateStatus } from "react-native";
import "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Colors, Fonts } from "../constants/theme";
import { useColorScheme } from "../hooks/use-color-scheme";
import { ArchivalThemeProvider } from "../hooks/use-theme-color";
import { applyResolvedSystemChrome, useThemeStore } from "../store/useThemeStore";
import { useAuthStore } from "../store/useAuthStore";

WebBrowser.maybeCompleteAuthSession();

export const unstable_settings = {
  anchor: "(tabs)",
};

export default function RootLayout() {
  const scheme = useColorScheme();
  const colors = Colors[scheme];
  const isDark = scheme === "dark";
  const preference = useThemeStore((s) => s.preference);
  const hydrateTheme = useThemeStore((s) => s.hydrateTheme);

  useEffect(() => {
    applyResolvedSystemChrome(scheme, preference);
  }, [scheme, preference]);

  const [fontsLoaded] = useFonts({
    ...Ionicons.font,
  });

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 30, // 30 seconds
            retry: 1,
            refetchOnWindowFocus: true,
          },
        },
      }),
  );

  const initAuth = useAuthStore((s) => s.initAuth);
  const performBackgroundCheckIn = useAuthStore((s) => s.performBackgroundCheckIn);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isLoading = useAuthStore((s) => s.isLoading);

  const segments = useSegments();
  const router = useRouter();

  // Global Auth Guard: automatically navigates to login on session expiration, or to tabs on login
  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === "(auth)";
    const isOAuthRedirect = (segments[0] as string) === "oauthredirect";

    if (!isAuthenticated && !inAuthGroup && !isOAuthRedirect) {
      router.replace("/(auth)/login");
    } else if (isAuthenticated && (inAuthGroup || isOAuthRedirect)) {
      router.replace("/(tabs)");
    }
  }, [isAuthenticated, isLoading, segments, router]);

  useEffect(() => {
    // Initialize theme preference & authentication from storage
    hydrateTheme();
    initAuth();

    // Refresh pulse and slide mobile refresh token only when authenticated and returning to active app
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === "active" && useAuthStore.getState().isAuthenticated) {
        performBackgroundCheckIn();
      }
    };

    const subscription = AppState.addEventListener("change", handleAppStateChange);

    return () => {
      subscription?.remove?.();
    };
  }, [initAuth, hydrateTheme, performBackgroundCheckIn]);

  const baseNavTheme = isDark ? NavDarkTheme : NavLightTheme;
  const baseExpoTheme = isDark ? ExpoDarkTheme : ExpoLightTheme;

  const archivalTheme = {
    ...baseNavTheme,
    ...baseExpoTheme,
    dark: isDark,
    colors: {
      ...baseNavTheme.colors,
      ...baseExpoTheme.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.gold,
    },
  };

  return (
    <SafeAreaProvider style={{ flex: 1, backgroundColor: colors.background }}>
      <ArchivalThemeProvider>
        <QueryClientProvider client={queryClient}>
          <NavThemeProvider value={archivalTheme}>
            <ExpoThemeProvider value={archivalTheme}>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.background },
                }}
              >
                <Stack.Screen
                  name="(tabs)"
                  options={{
                    headerShown: false,
                    contentStyle: { backgroundColor: colors.background },
                  }}
                />
                <Stack.Screen
                  name="(auth)/login"
                  options={{
                    headerShown: false,
                    contentStyle: { backgroundColor: colors.background },
                  }}
                />
                <Stack.Screen
                  name="oauthredirect"
                  options={{
                    headerShown: false,
                    animation: "none",
                    contentStyle: { backgroundColor: colors.background },
                  }}
                />
                <Stack.Screen
                  name="messages/create"
                  options={{
                    presentation: "modal",
                    headerShown: true,
                    title: "Compose Letter",
                    headerStyle: { backgroundColor: colors.background },
                    headerTintColor: colors.text,
                    headerTitleStyle: {
                      fontFamily: Fonts?.serif,
                      fontWeight: "600",
                      fontSize: 18,
                    },
                    headerShadowVisible: false,
                    contentStyle: { backgroundColor: colors.background },
                  }}
                />
                <Stack.Screen
                  name="messages/[id]"
                  options={{
                    headerShown: true,
                    title: "Sealed Letter",
                    headerStyle: { backgroundColor: colors.background },
                    headerTintColor: colors.text,
                    headerTitleStyle: {
                      fontFamily: Fonts?.serif,
                      fontWeight: "600",
                      fontSize: 18,
                    },
                    headerShadowVisible: false,
                    contentStyle: { backgroundColor: colors.background },
                  }}
                />
                <Stack.Screen
                  name="messages/[id]/edit"
                  options={{
                    presentation: "modal",
                    headerShown: true,
                    title: "Edit Letter",
                    headerStyle: { backgroundColor: colors.background },
                    headerTintColor: colors.text,
                    headerTitleStyle: {
                      fontFamily: Fonts?.serif,
                      fontWeight: "600",
                      fontSize: 18,
                    },
                    headerShadowVisible: false,
                    contentStyle: { backgroundColor: colors.background },
                  }}
                />
              </Stack>
              <StatusBar style={isDark ? "light" : "dark"} />
            </ExpoThemeProvider>
          </NavThemeProvider>
        </QueryClientProvider>
      </ArchivalThemeProvider>
    </SafeAreaProvider>
  );
}

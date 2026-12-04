import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import React from "react";
import { Platform, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Fonts } from "../../constants/theme";
import { useTheme } from "../../hooks/use-theme-color";
import { useResponsive } from "../../hooks/useResponsive";

export default function TabLayout() {
  const { colors, paperShadow } = useTheme();
  const { isWide } = useResponsive();
  const insets = useSafeAreaInsets();

  // Reserve 72px content height above system bottom inset:
  // React Navigation's BottomTabBar renders a 28px icon + 10px item padding + label stack (~58px).
  const mobileBottomInset = Math.max(insets.bottom, Platform.OS === "ios" ? 22 : 12);
  const mobileTabHeight = 72 + mobileBottomInset;

  return (
    <Tabs
      screenOptions={{
        sceneStyle: {
          backgroundColor: colors.background,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarHideOnKeyboard: true,
        tabBarStyle: isWide
          ? {
              position: "absolute",
              bottom: 18,
              alignSelf: "center",
              width: "90%",
              maxWidth: 440,
              backgroundColor: colors.surface,
              borderRadius: 999,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderWidth: 1,
              borderColor: colors.border,
              height: 64,
              paddingBottom: 8,
              paddingTop: 8,
              paddingHorizontal: 14,
              ...paperShadow,
            }
          : {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              borderTopWidth: StyleSheet.hairlineWidth,
              height: mobileTabHeight,
              paddingBottom: mobileBottomInset,
              paddingTop: 6,
            },
        tabBarItemStyle: isWide
          ? {
              borderRadius: 999,
              marginHorizontal: 4,
            }
          : undefined,
        tabBarLabelStyle: {
          fontFamily: Fonts?.sans,
          fontSize: 12,
          lineHeight: 16,
          fontWeight: "600",
          letterSpacing: 0.2,
          marginTop: 1,
        },
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Pulse",
          tabBarLabel: "Pulse",
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? "leaf" : "leaf-outline"}
              size={22}
              color={focused ? colors.primary : colors.textSubtle}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: "Letters",
          tabBarLabel: "Letters",
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? "mail" : "mail-outline"}
              size={22}
              color={focused ? colors.primary : colors.textSubtle}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Safeguards",
          tabBarLabel: "Safeguards",
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? "shield-checkmark" : "shield-checkmark-outline"}
              size={22}
              color={focused ? colors.primary : colors.textSubtle}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}

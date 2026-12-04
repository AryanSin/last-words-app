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

  // Reserve space above system gesture/navigation insets so icon + label never clip
  const mobileBottomInset = Math.max(insets.bottom, Platform.OS === "ios" ? 22 : 14);
  const mobileTabHeight = 58 + mobileBottomInset;

  return (
    <Tabs
      screenOptions={{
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
              paddingTop: 8,
            },
        tabBarItemStyle: isWide
          ? {
              borderRadius: 999,
              marginHorizontal: 4,
            }
          : {
              justifyContent: "center",
              paddingVertical: 2,
            },
        tabBarLabelStyle: {
          fontFamily: Fonts?.sans,
          fontSize: 11.5,
          lineHeight: 15,
          fontWeight: "600",
          letterSpacing: 0.2,
          marginTop: 2,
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

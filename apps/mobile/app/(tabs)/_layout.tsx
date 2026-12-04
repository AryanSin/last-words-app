import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import React from "react";
import { Platform, StyleSheet } from "react-native";
import { Fonts } from "../../constants/theme";
import { useTheme } from "../../hooks/use-theme-color";
import { useResponsive } from "../../hooks/useResponsive";

export default function TabLayout() {
  const { colors, paperShadow } = useTheme();
  const { isWide } = useResponsive();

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
              height: 62,
              paddingBottom: 6,
              paddingTop: 6,
              paddingHorizontal: 14,
              ...paperShadow,
            }
          : {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              borderTopWidth: StyleSheet.hairlineWidth,
              height: Platform.OS === "ios" ? 84 : 66,
              paddingBottom: Platform.OS === "ios" ? 26 : 10,
              paddingTop: 8,
            },
        tabBarItemStyle: isWide
          ? {
              borderRadius: 999,
              marginHorizontal: 4,
            }
          : undefined,
        tabBarLabelStyle: {
          fontFamily: Fonts?.sans,
          fontSize: 11,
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

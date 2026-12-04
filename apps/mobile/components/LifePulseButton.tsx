import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Platform,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { Fonts } from "../constants/theme";
import { useTheme } from "../hooks/use-theme-color";
import { biometricService, BiometricStatus } from "../services/biometricService";
import { WaxSealMark } from "./ArchivalMarks";

interface LifePulseButtonProps {
  onCheckIn: (biometricVerified: boolean) => Promise<void>;
  isLoading?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const LifePulseButton: React.FC<LifePulseButtonProps> = ({
  onCheckIn,
  isLoading = false,
  style,
}) => {
  const { colors, isDark } = useTheme();
  const [biometricInfo, setBiometricInfo] = useState<BiometricStatus | null>(null);
  const [biometricsEnabled, setBiometricsEnabled] = useState(false);

  const [pulseAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    Promise.all([biometricService.getStatus(), biometricService.isEnabled()]).then(
      ([status, enabled]) => {
        setBiometricInfo(status);
        setBiometricsEnabled(enabled);
      },
    );

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.12,
          duration: 1600,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1600,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();

    return () => animation.stop();
  }, [pulseAnim]);

  const handlePress = async () => {
    if (isLoading) return;

    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }

    let verified = false;
    const isBiometricsOn = await biometricService.isEnabled();

    if (isBiometricsOn && biometricInfo?.hasHardware && biometricInfo?.isEnrolled) {
      verified = await biometricService.authenticate(
        "Confirm your identity to renew your Last Words check-in",
      );
      if (!verified) {
        return;
      }
    }

    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }

    await onCheckIn(verified);
  };

  const usesBiometricPrompt =
    biometricsEnabled && biometricInfo?.hasHardware && biometricInfo?.isEnrolled;

  const helperCopy = usesBiometricPrompt
    ? biometricInfo?.biometricType === "Face ID"
      ? "Tap to confirm with Face ID"
      : "Tap to confirm with Fingerprint"
    : "One tap renews your quiet check-in cycle";

  return (
    <TouchableOpacity
      style={[
        styles.button,
        {
          backgroundColor: colors.primary,
          borderColor: colors.primary,
        },
        isLoading && styles.disabled,
        style,
      ]}
      onPress={handlePress}
      disabled={isLoading}
      activeOpacity={0.86}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel="I am here, confirm pulse"
      accessibilityHint={helperCopy}
      accessibilityState={{ disabled: isLoading, busy: isLoading }}
    >
      <View style={styles.emblemWrap}>
        <Animated.View
          style={[
            styles.halo,
            {
              backgroundColor: colors.onPrimary,
              transform: [{ scale: pulseAnim }],
            },
          ]}
        />
        {isLoading ? (
          <View style={[styles.loaderCircle, { backgroundColor: colors.goldSurface }]}>
            <ActivityIndicator color={colors.gold} size="small" />
          </View>
        ) : (
          <WaxSealMark
            size={40}
            fill={colors.gold}
            stroke={colors.goldBorder}
            innerColor="#FFFDF8"
          />
        )}
      </View>

      <View style={styles.textContainer}>
        <Text style={[styles.mainText, { color: colors.onPrimary }]}>
          I’m Here · Confirm Pulse
        </Text>
        <Text style={[styles.subText, { color: colors.onPrimary }]}>
          {helperCopy}
        </Text>
      </View>

      <View
        style={[
          styles.actionIconWrap,
          {
            borderColor: isDark
              ? "rgba(17, 28, 22, 0.28)"
              : "rgba(251, 248, 241, 0.35)",
          },
        ]}
      >
        <Ionicons
          name={
            usesBiometricPrompt
              ? biometricInfo?.biometricType === "Face ID"
                ? "scan-outline"
                : "finger-print-outline"
              : "checkmark"
          }
          size={18}
          color={colors.onPrimary}
        />
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 68,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 14,
  },
  disabled: {
    opacity: 0.72,
  },
  emblemWrap: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  halo: {
    position: "absolute",
    width: 44,
    height: 44,
    borderRadius: 22,
    opacity: 0.16,
  },
  loaderCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  textContainer: {
    flex: 1,
  },
  mainText: {
    fontFamily: Fonts?.serif,
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: 0.1,
  },
  subText: {
    fontFamily: Fonts?.sans,
    fontSize: 12,
    opacity: 0.88,
    marginTop: 2,
  },
  actionIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});

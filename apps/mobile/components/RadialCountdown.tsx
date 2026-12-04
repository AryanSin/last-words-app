import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Fonts } from "../constants/theme";
import { useTheme } from "../hooks/use-theme-color";

interface RadialCountdownProps {
  daysRemaining: number;
  totalDays: number;
  size?: number;
  strokeWidth?: number;
}

export const RadialCountdown: React.FC<RadialCountdownProps> = ({
  daysRemaining,
  totalDays,
  size = 212,
  strokeWidth = 5,
}) => {
  const { colors } = useTheme();

  const safeTotal = Math.max(totalDays, 1);
  const clampedRemaining = Math.max(0, Math.min(daysRemaining, safeTotal));
  const progress = clampedRemaining / safeTotal;

  const isCritical = daysRemaining <= 3;
  const isWarning = daysRemaining <= 7 && !isCritical;

  const accentColor = isCritical
    ? colors.danger
    : isWarning
      ? colors.warning
      : colors.primary;

  const statusPillBg = isCritical
    ? colors.dangerSurface
    : isWarning
      ? colors.warningSurface
      : colors.primarySurface;

  const statusPillBorder = isCritical
    ? colors.dangerBorder
    : isWarning
      ? colors.warningBorder
      : colors.primaryBorder;

  const statusText = isCritical
    ? "Grace Window"
    : isWarning
      ? "Check-In Soon"
      : "Active & Protected";

  const center = size / 2;
  const progressRadius = (size - strokeWidth * 2 - 12) / 2;
  const circumference = 2 * Math.PI * progressRadius;
  const strokeDashoffset = circumference - progress * circumference;

  const endAngleRad = (progress * 360 - 90) * (Math.PI / 180);
  const markerX = center + progressRadius * Math.cos(endAngleRad);
  const markerY = center + progressRadius * Math.sin(endAngleRad);

  return (
    <View style={styles.wrapper}>
      <View style={[styles.container, { width: size, height: size }]}>
        <Svg width={size} height={size} style={styles.svg}>
          {/* Track ring */}
          <Circle
            cx={center}
            cy={center}
            r={progressRadius}
            stroke={colors.borderSubtle}
            strokeWidth={strokeWidth}
            fill={colors.surface}
          />

          {/* Progress arc */}
          <Circle
            cx={center}
            cy={center}
            r={progressRadius}
            stroke={accentColor}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
            transform={`rotate(-90 ${center} ${center})`}
          />

          {/* Brass seal marker at progress edge */}
          {progress > 0.02 && (
            <Circle
              cx={markerX}
              cy={markerY}
              r={4.5}
              fill={colors.gold}
              stroke={colors.surface}
              strokeWidth={2}
            />
          )}
        </Svg>

        <View style={styles.innerContent}>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: statusPillBg,
                borderColor: statusPillBorder,
              },
            ]}
          >
            <View style={[styles.statusDot, { backgroundColor: accentColor }]} />
            <Text style={[styles.statusPillText, { color: accentColor }]}>
              {statusText}
            </Text>
          </View>

          <Text style={[styles.daysValue, { color: colors.text }]}>
            {daysRemaining}
          </Text>
          <Text style={[styles.daysUnit, { color: colors.textMuted }]}>
            {daysRemaining === 1 ? "day left" : "days left"}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  svg: {
    position: "absolute",
  },
  innerContent: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 8,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPillText: {
    fontFamily: Fonts?.sans,
    fontSize: 11.5,
    fontWeight: "600",
  },
  daysValue: {
    fontFamily: Fonts?.serif,
    fontSize: 54,
    fontWeight: "400",
    lineHeight: 58,
    fontVariant: ["tabular-nums"],
  },
  daysUnit: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    fontWeight: "500",
    marginTop: 2,
  },
});

import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Fonts } from "../constants/theme";
import { useTheme } from "../hooks/use-theme-color";
import { MessageItem } from "../hooks/useMessages";
import { EnvelopeFlapSeam, WaxSealMark } from "./ArchivalMarks";

interface VaultMessageCardProps {
  item: MessageItem;
  relationshipTag?: string;
  defaultThresholdDays?: number;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting?: boolean;
}

export const VaultMessageCard: React.FC<VaultMessageCardProps> = ({
  item,
  relationshipTag,
  defaultThresholdDays = 30,
  onPress,
  onEdit,
  onDelete,
  isDeleting = false,
}) => {
  const { colors, paperShadow } = useTheme();

  const isSent = item.status === "SENT";
  const isFailed = item.status === "FAILED";
  const isPending = item.status === "PENDING";

  const sealLabel = isSent
    ? "Delivered"
    : isFailed
      ? "Attention Needed"
      : "Sealed · Encrypted";

  const sealAccent = isSent
    ? colors.primary
    : isFailed
      ? colors.danger
      : colors.gold;

  const sealFill = isSent
    ? colors.primary
    : isFailed
      ? colors.danger
      : colors.gold;

  const recipientDisplay = item.recipientName?.trim() || "Designated Recipient";
  const letterSubject = item.title?.trim() || "Untitled Sealed Letter";
  const effectiveDelay = item.triggerAfterDays || defaultThresholdDays;

  const delayLabel = isSent
    ? item.sentAt
      ? `Dispatched ${new Date(item.sentAt).toLocaleDateString()}`
      : "Dispatched"
    : item.triggerAfterDays
      ? `${item.triggerAfterDays}d custom rule`
      : `${effectiveDelay}d cadence`;

  const countdownLabel =
    isPending && typeof item.daysRemaining === "number"
      ? item.daysRemaining <= 0
        ? "Dispatch pending"
        : `Releases in ${item.daysRemaining}d if silent`
      : null;

  return (
    <TouchableOpacity
      style={[
        styles.envelope,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
        paperShadow,
      ]}
      onPress={onPress}
      activeOpacity={0.86}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={`Sealed letter to ${recipientDisplay}: ${letterSubject}. Status: ${sealLabel}.`}
      accessibilityHint="Opens sealed letter details"
    >
      {/* Subtle architectural envelope flap seam */}
      <View style={styles.flapContainer} pointerEvents="none">
        <EnvelopeFlapSeam stroke={colors.borderSubtle} tint={colors.surfaceRaised} />
      </View>

      {/* Main Envelope Body (sensitive body content intentionally kept hidden until opened) */}
      <View style={styles.envelopeBody}>
        <View style={styles.topRow}>
          <View style={styles.addressBlock}>
            <View style={styles.badgeRow}>
              <View
                style={[
                  styles.sealStatusPill,
                  {
                    backgroundColor: isSent
                      ? colors.primarySurface
                      : isFailed
                        ? colors.dangerSurface
                        : colors.goldSurface,
                    borderColor: isSent
                      ? colors.primaryBorder
                      : isFailed
                        ? colors.dangerBorder
                        : colors.goldBorder,
                  },
                ]}
              >
                <Ionicons
                  name={isSent ? "checkmark-circle-outline" : isFailed ? "alert-circle-outline" : "lock-closed-outline"}
                  size={12}
                  color={sealAccent}
                />
                <Text style={[styles.sealStatusText, { color: sealAccent }]}>
                  {sealLabel}
                </Text>
              </View>

              {relationshipTag ? (
                <View
                  style={[
                    styles.tagPill,
                    {
                      backgroundColor: colors.surfaceRaised,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.tagPillText, { color: colors.textMuted }]}>
                    {relationshipTag}
                  </Text>
                </View>
              ) : null}
            </View>

            <Text style={[styles.recipientHeading, { color: colors.text }]} numberOfLines={1}>
              To {recipientDisplay}
            </Text>
            <Text style={[styles.subjectLine, { color: colors.textMuted }]} numberOfLines={1}>
              {letterSubject}
            </Text>
          </View>

          <View style={styles.sealCrestWrap}>
            <WaxSealMark
              size={40}
              fill={sealFill}
              stroke={colors.border}
              innerColor="#FFFDF8"
            />
          </View>
        </View>

        {/* Sealed privacy note instead of leaking sensitive letter body */}
        <View style={[styles.sealedStrip, { borderTopColor: colors.borderSubtle }]}>
          <View style={styles.metaCol}>
            <View style={styles.metaItem}>
              <Ionicons name="mail-outline" size={13} color={colors.textSubtle} />
              <Text style={[styles.metaText, { color: colors.textSubtle }]} numberOfLines={1}>
                {item.recipientEmail || "No email"}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Ionicons name="time-outline" size={13} color={colors.textSubtle} />
              <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
                {delayLabel}
                {countdownLabel ? ` · ${countdownLabel}` : ""}
              </Text>
            </View>
          </View>

          {/* Footer actions (>= 44pt targets) */}
          <View style={styles.actionsRow}>
            {isPending && (
              <TouchableOpacity
                style={[styles.iconActionBtn, { borderColor: colors.border, backgroundColor: colors.surfaceRaised }]}
                onPress={onEdit}
                activeOpacity={0.75}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={`Edit letter to ${recipientDisplay}`}
              >
                <Ionicons name="create-outline" size={17} color={colors.text} />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[
                styles.iconActionBtn,
                { borderColor: colors.dangerBorder, backgroundColor: colors.dangerSurface },
              ]}
              onPress={onDelete}
              disabled={isDeleting}
              activeOpacity={0.75}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={`Delete letter to ${recipientDisplay}`}
            >
              {isDeleting ? (
                <ActivityIndicator size="small" color={colors.danger} />
              ) : (
                <Ionicons name="trash-outline" size={17} color={colors.danger} />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  envelope: {
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
    overflow: "hidden",
  },
  flapContainer: {
    height: 26,
    width: "100%",
  },
  envelopeBody: {
    paddingHorizontal: 18,
    paddingBottom: 16,
    paddingTop: 2,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  addressBlock: {
    flex: 1,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  sealStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  sealStatusText: {
    fontFamily: Fonts?.sans,
    fontSize: 11,
    fontWeight: "600",
  },
  tagPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  tagPillText: {
    fontFamily: Fonts?.sans,
    fontSize: 11,
    fontWeight: "600",
  },
  recipientHeading: {
    fontFamily: Fonts?.serif,
    fontSize: 18,
    fontWeight: "600",
    lineHeight: 24,
  },
  subjectLine: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    marginTop: 2,
  },
  sealCrestWrap: {
    paddingTop: 4,
  },
  sealedStrip: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  metaCol: {
    flex: 1,
    gap: 4,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  metaText: {
    fontFamily: Fonts?.sans,
    fontSize: 12,
    flexShrink: 1,
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconActionBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});

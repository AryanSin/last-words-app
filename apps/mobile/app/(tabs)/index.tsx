import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BotanicalCrest } from "../../components/ArchivalMarks";
import { LifePulseButton } from "../../components/LifePulseButton";
import { RadialCountdown } from "../../components/RadialCountdown";
import { VaultGuideModal } from "../../components/VaultGuideModal";
import { Fonts } from "../../constants/theme";
import { useTheme } from "../../hooks/use-theme-color";
import { useMessages, useSwitchStatus } from "../../hooks/useMessages";
import { useResponsive } from "../../hooks/useResponsive";
import { useAuthStore } from "../../store/useAuthStore";

const HERO_CADENCE_PRESETS = [7, 30, 90, 365] as const;

function formatDueDate(lastCheckInIso?: string, thresholdDays?: number): string {
  if (!thresholdDays) return "—";
  const base = lastCheckInIso ? new Date(lastCheckInIso) : new Date();
  if (Number.isNaN(base.getTime())) return "—";
  const due = new Date(base.getTime() + thresholdDays * 24 * 60 * 60 * 1000);
  return due.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatShortDate(iso?: string): string {
  if (!iso) return "Today";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Recently";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function PulseHeroScreen() {
  const { colors, paperShadow } = useTheme();
  const { isWide, isSmallMobile } = useResponsive();
  const router = useRouter();

  const user = useAuthStore((s) => s.user);
  const checkIn = useAuthStore((s) => s.checkIn);
  const refreshUserProfile = useAuthStore((s) => s.refreshUserProfile);
  const updateUserTriggerDays = useAuthStore((s) => s.updateUserTriggerDays);

  const {
    data: switchStatus,
    isLoading: switchLoading,
    refetch: refetchSwitch,
    isRefetching: switchRefetching,
  } = useSwitchStatus();

  const {
    data: messagesData,
    refetch: refetchMessages,
    isRefetching: messagesRefetching,
  } = useMessages(1, 50);

  const [checkingIn, setCheckingIn] = useState(false);
  const [updatingCadence, setUpdatingCadence] = useState<number | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [showGuideModal, setShowGuideModal] = useState(false);

  const onRefresh = useCallback(async () => {
    await Promise.all([refetchSwitch(), refetchMessages(), refreshUserProfile()]);
  }, [refetchSwitch, refetchMessages, refreshUserProfile]);

  useEffect(() => {
    if (!statusNotice) return;
    const timer = setTimeout(() => setStatusNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [statusNotice]);

  const handleCheckIn = async (biometricVerified: boolean) => {
    setCheckingIn(true);
    try {
      await checkIn(biometricVerified);
      await refetchSwitch();
      setStatusNotice({
        type: "success",
        text: "Pulse confirmed — your next check-in date is renewed.",
      });
    } catch (err: any) {
      setStatusNotice({
        type: "error",
        text: err.message || "Could not confirm pulse right now. Please try again.",
      });
    } finally {
      setCheckingIn(false);
    }
  };

  const handleSelectCadence = async (days: number) => {
    if (updatingCadence !== null) return;
    const currentThreshold =
      switchStatus?.inactivityThreshold ?? user?.defaultTriggerAfterDays ?? 30;
    if (currentThreshold === days) return;

    setUpdatingCadence(days);
    try {
      await updateUserTriggerDays(days);
      await Promise.all([refetchSwitch(), refreshUserProfile()]);
      setStatusNotice({
        type: "success",
        text: `Check-in cadence set to every ${days} days.`,
      });
    } catch (err: any) {
      setStatusNotice({
        type: "error",
        text: err.message || "Could not update check-in cadence.",
      });
    } finally {
      setUpdatingCadence(null);
    }
  };

  const triggerDays =
    switchStatus?.inactivityThreshold ?? user?.defaultTriggerAfterDays ?? 30;
  const daysRemaining = switchStatus?.daysRemaining ?? triggerDays;
  const lastCheckInAt = switchStatus?.lastLoginAt ?? user?.lastLoginAt;
  const soonestMessage = switchStatus?.soonestMessage;
  const totalMessages = switchStatus?.totalMessages ?? messagesData?.total ?? 0;
  const pendingMessages =
    switchStatus?.pendingMessages ?? messagesData?.pendingCount ?? 0;

  const dueDateLabel = useMemo(
    () => formatDueDate(lastCheckInAt, triggerDays),
    [lastCheckInAt, triggerDays],
  );

  const lastConfirmedLabel = useMemo(
    () => formatShortDate(lastCheckInAt),
    [lastCheckInAt],
  );

  const isCustomCadence = !HERO_CADENCE_PRESETS.includes(
    triggerDays as (typeof HERO_CADENCE_PRESETS)[number],
  );

  if (switchLoading && !switchStatus) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textMuted }]}>
            Loading pulse schedule…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isWide && styles.scrollContentWide,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={switchRefetching || messagesRefetching}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.centerColumn}>
          {/* Quiet Header */}
          <View style={styles.masthead}>
            <View style={styles.mastheadBrand}>
              <BotanicalCrest size={28} color={colors.primary} />
              <Text style={[styles.brandHeading, { color: colors.text }]}>
                Last Words
              </Text>
            </View>

            <TouchableOpacity
              style={[
                styles.iconCircleBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
              onPress={() => setShowGuideModal(true)}
              activeOpacity={0.75}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Open Stewardship Guide"
            >
              <Ionicons name="help-outline" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Primary Sanctuary Card — Status, Unmistakable Due Date, One-Tap Action */}
          <View
            style={[
              styles.heroSheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
              paperShadow,
            ]}
          >
            <RadialCountdown
              daysRemaining={daysRemaining}
              totalDays={triggerDays}
              size={isSmallMobile ? 196 : 216}
            />

            {/* Unmistakable Next Check-In Date */}
            <View style={styles.dueDateBlock}>
              <Text style={[styles.dueLabel, { color: colors.textMuted }]}>
                Next check-in due
              </Text>
              <Text style={[styles.dueDateValue, { color: colors.text }]}>
                {dueDateLabel}
              </Text>
              <Text style={[styles.lastCheckInText, { color: colors.textSubtle }]}>
                Last confirmed {lastConfirmedLabel}
              </Text>
            </View>

            {/* Primary Focal CTA */}
            <LifePulseButton
              onCheckIn={handleCheckIn}
              isLoading={checkingIn}
              style={{ marginTop: 22 }}
            />

            {statusNotice && (
              <View
                style={[
                  styles.noticeBanner,
                  {
                    backgroundColor:
                      statusNotice.type === "success"
                        ? colors.primarySurface
                        : colors.dangerSurface,
                    borderColor:
                      statusNotice.type === "success"
                        ? colors.primaryBorder
                        : colors.dangerBorder,
                  },
                ]}
                accessibilityLiveRegion="polite"
              >
                <Ionicons
                  name={
                    statusNotice.type === "success"
                      ? "checkmark-circle-outline"
                      : "alert-circle-outline"
                  }
                  size={17}
                  color={
                    statusNotice.type === "success" ? colors.primary : colors.danger
                  }
                />
                <Text
                  style={[
                    styles.noticeText,
                    {
                      color:
                        statusNotice.type === "success" ? colors.primary : colors.danger,
                    },
                  ]}
                >
                  {statusNotice.text}
                </Text>
              </View>
            )}

            {/* Quiet Cadence Selector */}
            <View style={[styles.cadenceSection, { borderTopColor: colors.borderSubtle }]}>
              <View style={styles.cadenceHeaderRow}>
                <Text style={[styles.cadenceLabel, { color: colors.textMuted }]}>
                  Check-in every
                </Text>
                {isCustomCadence ? (
                  <TouchableOpacity
                    onPress={() => router.push("/(tabs)/settings")}
                    activeOpacity={0.75}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel={`Custom cadence ${triggerDays} days`}
                  >
                    <Text style={[styles.customCadenceText, { color: colors.primary }]}>
                      {triggerDays}d custom
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={styles.cadenceChipRow}>
                {HERO_CADENCE_PRESETS.map((preset) => {
                  const selected = triggerDays === preset;
                  const busy = updatingCadence === preset;
                  return (
                    <TouchableOpacity
                      key={preset}
                      style={[
                        styles.cadenceChip,
                        {
                          backgroundColor: selected
                            ? colors.primarySurface
                            : colors.surfaceRaised,
                          borderColor: selected ? colors.primary : colors.border,
                        },
                      ]}
                      onPress={() => handleSelectCadence(preset)}
                      disabled={updatingCadence !== null}
                      activeOpacity={0.75}
                      accessible={true}
                      accessibilityRole="button"
                      accessibilityLabel={`Every ${preset} days`}
                      accessibilityState={{ selected }}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                      ) : (
                        <Text
                          style={[
                            styles.cadenceChipText,
                            { color: selected ? colors.primary : colors.textMuted },
                            selected && { fontWeight: "700" },
                          ]}
                        >
                          {preset}d
                        </Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Single Quiet Footer Link to Sealed Letters */}
          <TouchableOpacity
            style={[
              styles.vaultLinkRow,
              { borderColor: colors.border, backgroundColor: colors.surfaceRaised },
            ]}
            onPress={() =>
              router.push(
                totalMessages === 0 ? "/messages/create" : "/(tabs)/messages",
              )
            }
            activeOpacity={0.78}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={
              totalMessages === 0
                ? "Compose your first sealed letter"
                : `View ${totalMessages} sealed letters`
            }
          >
            <View style={styles.vaultLinkLeft}>
              <Ionicons name="mail-outline" size={18} color={colors.gold} />
              <Text style={[styles.vaultLinkText, { color: colors.text }]}>
                {totalMessages === 0
                  ? "Write your first sealed letter"
                  : `${pendingMessages} sealed ${pendingMessages === 1 ? "letter" : "letters"} awaiting check-in`}
              </Text>
            </View>
            <View style={styles.vaultLinkRight}>
              <Text style={[styles.vaultLinkAction, { color: colors.primary }]}>
                {totalMessages === 0
                  ? "Compose"
                  : soonestMessage
                    ? `Next: ${soonestMessage.daysRemaining}d`
                    : "Vault"}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.primary} />
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <VaultGuideModal
        visible={showGuideModal}
        onClose={() => setShowGuideModal(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingText: {
    fontFamily: Fonts?.serif,
    fontSize: 16,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 112,
    flexGrow: 1,
  },
  scrollContentWide: {
    justifyContent: "center",
    paddingHorizontal: 28,
    paddingTop: 24,
    paddingBottom: 120,
  },
  centerColumn: {
    width: "100%",
    maxWidth: 500,
    alignSelf: "center",
    gap: 16,
  },
  masthead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  mastheadBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandHeading: {
    fontFamily: Fonts?.serif,
    fontSize: 23,
    fontWeight: "600",
  },
  iconCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  heroSheet: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 22,
  },
  dueDateBlock: {
    alignItems: "center",
    marginTop: 18,
  },
  dueLabel: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    fontWeight: "500",
  },
  dueDateValue: {
    fontFamily: Fonts?.serif,
    fontSize: 25,
    fontWeight: "600",
    marginTop: 3,
    letterSpacing: -0.2,
  },
  lastCheckInText: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
    marginTop: 4,
  },
  noticeBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  noticeText: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    fontWeight: "500",
    flex: 1,
  },
  cadenceSection: {
    marginTop: 22,
    paddingTop: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cadenceHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  cadenceLabel: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    fontWeight: "600",
  },
  customCadenceText: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    fontWeight: "600",
  },
  cadenceChipRow: {
    flexDirection: "row",
    gap: 8,
  },
  cadenceChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cadenceChipText: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  vaultLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  vaultLinkLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  vaultLinkText: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    fontWeight: "500",
    flexShrink: 1,
  },
  vaultLinkRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  vaultLinkAction: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    fontWeight: "600",
  },
});

import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ConfirmModal } from "../../components/ConfirmModal";
import { SecurityAuthModal } from "../../components/SecurityAuthModal";
import { VaultGuideModal } from "../../components/VaultGuideModal";
import { Fonts } from "../../constants/theme";
import { useResponsive } from "../../hooks/useResponsive";
import { useTheme } from "../../hooks/use-theme-color";
import { api } from "../../services/apiClient";
import { biometricService, BiometricStatus } from "../../services/biometricService";
import { useAuthStore } from "../../store/useAuthStore";
import { ThemePreference } from "../../store/useThemeStore";

const PRESET_DAYS = [7, 30, 90, 180, 365];

export default function SettingsScreen() {
  const router = useRouter();
  const { colors, isDark, preference, setPreference, paperShadow } = useTheme();
  const { isWide } = useResponsive();

  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const logout = useAuthStore((s) => s.logout);
  const updateUserTriggerDays = useAuthStore((s) => s.updateUserTriggerDays);

  const [days, setDays] = useState(
    user?.defaultTriggerAfterDays?.toString() || "365",
  );
  const [daysError, setDaysError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showDisableAuthModal, setShowDisableAuthModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);

  const validateDays = (value: string): string => {
    if (!value.trim()) {
      return "Inactivity threshold cannot be empty.";
    }
    const num = parseInt(value.trim(), 10);
    if (isNaN(num) || !/^\d+$/.test(value.trim())) {
      return "Please enter a valid whole number of days.";
    }
    if (num < 1 || num > 3650) {
      return "Inactivity duration must be between 1 and 3,650 days (up to 10 years).";
    }
    return "";
  };

  const handleDaysChange = (text: string) => {
    setDays(text);
    if (statusMessage) setStatusMessage("");
    const err = validateDays(text);
    setDaysError(err);
  };

  const handleSelectPreset = (preset: number) => {
    setDays(preset.toString());
    setDaysError("");
    if (statusMessage) setStatusMessage("");
  };

  // Biometric preferences state
  const [biometricStatus, setBiometricStatus] = useState<BiometricStatus | null>(null);
  const [biometricsEnabled, setBiometricsEnabled] = useState(false);

  useEffect(() => {
    biometricService.getStatus().then((status) => {
      setBiometricStatus(status);
      if (status.hasHardware && status.isEnrolled) {
        biometricService.isEnabled().then(setBiometricsEnabled);
      }
    });
  }, []);

  const handleToggleBiometrics = async (val: boolean) => {
    if (val) {
      if (biometricStatus?.hasHardware && biometricStatus?.isEnrolled) {
        // Require verification before turning on
        const verified = await biometricService.authenticate(
          `Confirm your ${biometricStatus.biometricType} identity to enable biometric pulse verification`,
        );
        if (!verified) return;
      }
      setBiometricsEnabled(true);
      await biometricService.setEnabled(true);
      setStatusMessage(`${biometricStatus?.biometricType || "Biometric"} pulse check-in enabled.`);
    } else {
      // Disabling Face ID / biometric pulse check-in MUST require authentication
      if (biometricStatus?.hasHardware && biometricStatus?.isEnrolled) {
        const verified = await biometricService.authenticate(
          `Confirm your ${biometricStatus.biometricType} to disable pulse check-in`,
          { allowFallbackOnUnsupported: false, fallbackLabel: "Enter Password" },
        );
        if (verified) {
          setBiometricsEnabled(false);
          await biometricService.setEnabled(false);
          setStatusMessage(`${biometricStatus.biometricType} pulse check-in disabled.`);
          if (Platform.OS !== "web") {
            Alert.alert(
              "Biometrics Disabled",
              `${biometricStatus.biometricType} pulse check-in has been disabled.`,
            );
          }
          return;
        }
      }

      // Biometric prompt was cancelled, failed, or device has no enrolled biometrics/web:
      // Show Password Authentication Modal
      setShowDisableAuthModal(true);
    }
  };

  const handleVerifyPasswordToDisable = async (password: string): Promise<boolean> => {
    try {
      const res = await api.user.verifyPassword(password);
      if (res?.verified) {
        setShowDisableAuthModal(false);
        setBiometricsEnabled(false);
        await biometricService.setEnabled(false);
        setStatusMessage(
          `${biometricStatus?.biometricType || "Biometric"} pulse check-in disabled.`,
        );
        if (Platform.OS !== "web") {
          Alert.alert(
            "Biometrics Disabled",
            `${biometricStatus?.biometricType || "Biometric"} pulse check-in has been disabled.`,
          );
        }
        return true;
      }
      return false;
    } catch (err: any) {
      throw new Error(err.message || "Incorrect password. Please try again.");
    }
  };

  const handleRetryBiometricsInModal = async () => {
    if (!biometricStatus?.hasHardware || !biometricStatus?.isEnrolled) return;
    const verified = await biometricService.authenticate(
      `Confirm your ${biometricStatus.biometricType} to disable pulse check-in`,
      { allowFallbackOnUnsupported: false },
    );
    if (verified) {
      setShowDisableAuthModal(false);
      setBiometricsEnabled(false);
      await biometricService.setEnabled(false);
      setStatusMessage(`${biometricStatus.biometricType} pulse check-in disabled.`);
      if (Platform.OS !== "web") {
        Alert.alert(
          "Biometrics Disabled",
          `${biometricStatus.biometricType} pulse check-in has been disabled.`,
        );
      }
    }
  };

  const handleCancelDisableModal = () => {
    setShowDisableAuthModal(false);
    // Keep switch ON since authentication was not completed
    setBiometricsEnabled(true);
  };

  const handleSaveTrigger = async () => {
    setStatusMessage("");
    const err = validateDays(days);
    if (err) {
      setDaysError(err);
      return;
    }
    setDaysError("");
    setSaving(true);
    try {
      const num = parseInt(days.trim(), 10);
      await updateUserTriggerDays(num);
      setStatusMessage(`Default inactivity trigger set to ${num} days.`);
      if (Platform.OS !== "web") {
        Alert.alert("Updated", `Default inactivity trigger set to ${num} days.`);
      }
    } catch (err: any) {
      const msg = err.message || "Failed to update default trigger days.";
      setStatusMessage(msg);
      if (Platform.OS !== "web") {
        Alert.alert("Update Failed", msg);
      }
    } finally {
      setSaving(false);
    }
  };

  const performLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setShowLogoutModal(false);
      router.replace("/(auth)/login");
    } catch (err) {
      setShowLogoutModal(false);
      router.replace("/(auth)/login");
    } finally {
      setLoggingOut(false);
    }
  };

  if (isLoading || !user) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isWide && styles.scrollContentWide,
        ]}
      >
        {/* Screen Header */}
        <View style={styles.headerContainer}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Safeguards</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textMuted }]}>
            Check-in cadence, verification controls, and appearance
          </Text>
        </View>

        {statusMessage ? (
          <View
            style={[
              styles.statusBanner,
              {
                backgroundColor: colors.primarySurface,
                borderColor: colors.primaryBorder,
              },
            ]}
          >
            <Text style={[styles.statusBannerText, { color: colors.primary }]}>{statusMessage}</Text>
          </View>
        ) : null}

        {/* Verified Account Identity */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
            paperShadow,
          ]}
        >
          <View style={styles.userHeader}>
            <View
              style={[
                styles.avatar,
                { backgroundColor: colors.primarySurface, borderColor: colors.primaryBorder },
              ]}
            >
              <Text style={[styles.avatarText, { color: colors.primary }]}>
                {(user?.name || user?.email || "U")[0].toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.userNameRow}>
                <Text style={[styles.userName, { color: colors.text }]}>
                  {user?.name || "Steward"}
                </Text>
                <View
                  style={[
                    styles.memberBadge,
                    { backgroundColor: colors.primarySurface, borderColor: colors.primaryBorder },
                  ]}
                >
                  <Text style={[styles.memberBadgeText, { color: colors.primary }]}>
                    Verified
                  </Text>
                </View>
              </View>
              <Text style={[styles.userEmail, { color: colors.textMuted }]}>
                {user?.email || user?.phoneNumber || "No verified contact email"}
              </Text>
            </View>
          </View>
        </View>

        {/* Paper Appearance Preference */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
            paperShadow,
          ]}
        >
          <Text style={[styles.cardSectionTitle, { color: colors.text }]}>
            Stationery Appearance
          </Text>
          <Text style={[styles.cardDescription, { color: colors.textMuted }]}>
            Choose warm daylight ivory paper, espresso study dark mode, or match your device setting.
          </Text>
          <View
            style={[
              styles.appearanceBar,
              { backgroundColor: colors.surfaceRaised, borderColor: colors.borderSubtle },
            ]}
          >
            {(
              [
                { key: "light", label: "Warm Ivory", icon: "sunny-outline" },
                { key: "dark", label: "Dark Study", icon: "moon-outline" },
                { key: "system", label: "System", icon: "contrast-outline" },
              ] as { key: ThemePreference; label: string; icon: keyof typeof Ionicons.glyphMap }[]
            ).map((opt) => {
              const selected = preference === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[
                    styles.appearanceOption,
                    selected && {
                      backgroundColor: colors.primary,
                      borderColor: colors.primary,
                      borderWidth: 1,
                    },
                  ]}
                  onPress={() => {
                    setPreference(opt.key);
                  }}
                  activeOpacity={0.78}
                  accessible={true}
                  accessibilityRole="button"
                  accessibilityLabel={`Switch theme to ${opt.label}`}
                  accessibilityState={{ selected }}
                >
                  <Ionicons
                    name={opt.icon}
                    size={15}
                    color={selected ? colors.onPrimary : colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.appearanceOptionText,
                      { color: selected ? colors.onPrimary : colors.textMuted },
                      selected && { fontWeight: "700" },
                    ]}
                    numberOfLines={1}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={[styles.appearanceActiveNote, { color: colors.textSubtle }]}>
            {preference === "system"
              ? `Following device theme (currently ${isDark ? "Dark Study" : "Warm Ivory"})`
              : preference === "dark"
                ? "Active: Dark Study"
                : "Active: Warm Ivory"}
          </Text>
        </View>

        {/* Biometric Security Setting Card */}
        {biometricStatus && biometricStatus.hasHardware && (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
              paperShadow,
            ]}
          >
            <View style={styles.biometricRow}>
              <View style={styles.biometricLeft}>
                <View
                  style={[
                    styles.biometricIconBox,
                    {
                      backgroundColor: colors.primarySurface,
                      borderColor: colors.primaryBorder,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Ionicons
                    name={
                      biometricStatus.biometricType === "Face ID"
                        ? "scan-outline"
                        : "finger-print-outline"
                    }
                    size={20}
                    color={colors.primary}
                  />
                </View>
                <View style={styles.biometricTextWrap}>
                  <Text style={[styles.cardSectionTitle, { color: colors.text }]}>
                    {biometricStatus.biometricType} Pulse Check-In
                  </Text>
                  <Text style={[styles.cardDescription, { color: colors.textMuted, marginBottom: 0 }]}>
                    Require biometric confirmation when confirming your pulse
                  </Text>
                </View>
              </View>
              <Switch
                value={biometricsEnabled}
                onValueChange={handleToggleBiometrics}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFDF8"
                accessibilityLabel={`${biometricStatus.biometricType} Pulse Check-In`}
              />
            </View>
          </View>
        )}

        {/* Default Check-In Cadence Configuration */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
            paperShadow,
          ]}
        >
          <Text style={[styles.cardSectionTitle, { color: colors.text }]}>
            Default Check-In Cadence
          </Text>
          <Text style={[styles.cardDescription, { color: colors.textMuted }]}>
            Sets the interval between quiet check-ins unless an individual letter specifies a custom rule. Multiple reminders always precede any release.
          </Text>

          <View style={styles.presetRow}>
            {PRESET_DAYS.map((preset) => {
              const isSelected = parseInt(days, 10) === preset;
              return (
                <TouchableOpacity
                  key={preset}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: isSelected ? colors.primarySurface : colors.surfaceRaised,
                      borderColor: isSelected ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => handleSelectPreset(preset)}
                  activeOpacity={0.75}
                  accessible={true}
                  accessibilityRole="button"
                  accessibilityLabel={`${preset} days cadence`}
                  accessibilityState={{ selected: isSelected }}
                >
                  <Text
                    style={[
                      styles.presetText,
                      {
                        color: isSelected ? colors.primary : colors.textMuted,
                        fontWeight: isSelected ? "700" : "600",
                      },
                    ]}
                  >
                    {preset}d
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.inputRow}>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBackground,
                  borderColor: daysError ? colors.danger : colors.border,
                  color: colors.text,
                },
              ]}
              value={days}
              onChangeText={handleDaysChange}
              keyboardType="number-pad"
              maxLength={4}
              returnKeyType="done"
              onSubmitEditing={handleSaveTrigger}
              placeholder="e.g. 30"
              placeholderTextColor={colors.textSubtle}
              accessibilityLabel="Check-in cadence days"
              aria-invalid={!!daysError}
            />
            <TouchableOpacity
              style={[
                styles.saveButton,
                { backgroundColor: colors.primary },
                (saving || !!daysError || !days.trim()) && styles.buttonDisabled,
              ]}
              onPress={handleSaveTrigger}
              disabled={saving || !!daysError || !days.trim()}
              activeOpacity={0.85}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Save check-in cadence"
              accessibilityState={{ disabled: saving || !!daysError || !days.trim(), busy: saving }}
            >
              {saving ? (
                <ActivityIndicator color={colors.onPrimary} size="small" />
              ) : (
                <Text style={[styles.saveButtonText, { color: colors.onPrimary }]}>
                  Save
                </Text>
              )}
            </TouchableOpacity>
          </View>
          {daysError ? (
            <View style={styles.inlineErrorRow} accessibilityRole="alert">
              <Ionicons name="alert-circle" size={14} color={colors.danger} />
              <Text style={[styles.inlineErrorText, { color: colors.danger }]}>{daysError}</Text>
            </View>
          ) : null}
        </View>

        {/* Pre-Dispatch Grace & Reminder Schedule */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
            paperShadow,
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <Ionicons name="notifications-outline" size={18} color={colors.gold} />
            <Text style={[styles.cardSectionTitle, { color: colors.text, marginBottom: 0 }]}>
              Advance Notice & Grace Window
            </Text>
          </View>
          <Text style={[styles.cardDescription, { color: colors.textMuted, marginTop: 6 }]}>
            Before any sealed letter is sent, Email reminders arrive at {user?.email || "your registered address"}:
          </Text>

          <View style={styles.timelineList}>
            <View style={styles.timelineItem}>
              <View style={[styles.timelineDot, { backgroundColor: colors.primary }]} />
              <View style={styles.timelineContent}>
                <Text style={[styles.timelineTitle, { color: colors.text }]}>
                  14 Days Remaining · Gentle Reminder
                </Text>
                <Text style={[styles.timelineDesc, { color: colors.textMuted }]}>
                  Quiet Email prompting a quick pulse confirmation.
                </Text>
              </View>
            </View>

            <View style={styles.timelineItem}>
              <View style={[styles.timelineDot, { backgroundColor: colors.warning }]} />
              <View style={styles.timelineContent}>
                <Text style={[styles.timelineTitle, { color: colors.warning }]}>
                  7 Days Remaining · Follow-Up Notice
                </Text>
                <Text style={[styles.timelineDesc, { color: colors.textMuted }]}>
                  Second reminder in case you are traveling or offline.
                </Text>
              </View>
            </View>

            <View style={styles.timelineItem}>
              <View style={[styles.timelineDot, { backgroundColor: colors.danger }]} />
              <View style={styles.timelineContent}>
                <Text style={[styles.timelineTitle, { color: colors.danger }]}>
                  24 Hours Remaining · Final Grace Period
                </Text>
                <Text style={[styles.timelineDesc, { color: colors.textMuted }]}>
                  Confirming pulse at any time immediately halts release.
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Stewardship Guide */}
        <TouchableOpacity
          style={[
            styles.guideCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
            paperShadow,
          ]}
          onPress={() => setShowGuideModal(true)}
          activeOpacity={0.8}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel="Open Stewardship Guide"
        >
          <View style={styles.guideCardLeft}>
            <View
              style={[
                styles.guideIconBox,
                {
                  backgroundColor: colors.primarySurface,
                  borderColor: colors.primaryBorder,
                  borderWidth: 1,
                },
              ]}
            >
              <Ionicons name="book-outline" size={19} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.guideTitle, { color: colors.text }]}>Stewardship Guide</Text>
              <Text style={[styles.guideSubtitle, { color: colors.textMuted }]}>
                Privacy guarantees, grace windows, and Email delivery
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} />
        </TouchableOpacity>

        {/* Encryption Guarantee */}
        <View
          style={[
            styles.cryptoCard,
            { backgroundColor: colors.primarySurface, borderColor: colors.primaryBorder },
          ]}
        >
          <Ionicons name="lock-closed-outline" size={18} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.cryptoTitle, { color: colors.text }]}>AES-256-GCM Sealed at Rest</Text>
            <Text style={[styles.cryptoSubtitle, { color: colors.textMuted }]}>
              Letters are encrypted with unique IVs and authentication tags until triggered.
            </Text>
          </View>
        </View>

        {/* Sign Out */}
        <TouchableOpacity
          style={[
            styles.logoutButton,
            {
              backgroundColor: colors.dangerSurface,
              borderColor: colors.dangerBorder,
            },
            loggingOut && styles.buttonDisabled,
          ]}
          onPress={() => setShowLogoutModal(true)}
          disabled={loggingOut}
          activeOpacity={0.8}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel="Sign Out of Last Words"
          accessibilityState={{ disabled: loggingOut, busy: loggingOut }}
        >
          {loggingOut ? (
            <ActivityIndicator color={colors.danger} size="small" />
          ) : (
            <>
              <Ionicons name="log-out-outline" size={20} color={colors.danger} />
              <Text style={[styles.logoutButtonText, { color: colors.danger }]}>Sign Out</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>

      {/* Cross-Platform Custom Sign Out Confirmation Modal */}
      <ConfirmModal
        visible={showLogoutModal}
        title="Sign Out"
        message="Are you sure you want to sign out of your Last Words account on this device?"
        confirmText="Sign Out"
        cancelText="Cancel"
        isDestructive={true}
        isLoading={loggingOut}
        iconName="log-out-outline"
        onConfirm={performLogout}
        onCancel={() => setShowLogoutModal(false)}
      />

      {/* Security Authentication Modal for Disabling Biometrics */}
      <SecurityAuthModal
        visible={showDisableAuthModal}
        title={`Disable ${biometricStatus?.biometricType || "Biometric"} Check-In`}
        description={`Authentication is required to disable ${biometricStatus?.biometricType || "biometric"} pulse check-in. Confirm with your account password or biometric verification.`}
        biometricType={biometricStatus?.biometricType || "Face ID"}
        hasBiometrics={Boolean(biometricStatus?.hasHardware && biometricStatus?.isEnrolled)}
        onRetryBiometrics={handleRetryBiometricsInModal}
        onVerifyPassword={handleVerifyPasswordToDisable}
        onCancel={handleCancelDisableModal}
      />

      {/* Vault Guide & FAQ Modal */}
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
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  scrollContentWide: {
    maxWidth: 800,
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: 28,
    paddingTop: 28,
    paddingBottom: 110,
  },
  headerContainer: {
    marginBottom: 18,
  },
  headerTitle: {
    fontFamily: Fonts?.serif,
    fontSize: 27,
    fontWeight: "600",
    lineHeight: 32,
  },
  headerSubtitle: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    marginTop: 2,
    lineHeight: 19,
  },
  statusBanner: {
    borderWidth: 1,
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  statusBannerText: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    fontWeight: "600",
  },
  card: {
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
  },
  appearanceBar: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  appearanceOption: {
    flex: 1,
    minHeight: 42,
    borderRadius: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 6,
  },
  appearanceOptionText: {
    fontFamily: Fonts?.sans,
    fontSize: 12,
    fontWeight: "500",
  },
  appearanceActiveNote: {
    fontFamily: Fonts?.sans,
    fontSize: 12,
    marginTop: 8,
  },
  userHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    fontFamily: Fonts?.serif,
    fontSize: 22,
    fontWeight: "600",
  },
  userNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  userName: {
    fontFamily: Fonts?.serif,
    fontSize: 19,
    fontWeight: "600",
  },
  memberBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  memberBadgeText: {
    fontFamily: Fonts?.sans,
    fontSize: 11,
    fontWeight: "600",
  },
  userEmail: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    marginTop: 2,
  },
  biometricRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  biometricLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    marginRight: 12,
  },
  biometricIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  biometricTextWrap: {
    flex: 1,
  },
  cardSectionTitle: {
    fontFamily: Fonts?.serif,
    fontSize: 17,
    fontWeight: "600",
    marginBottom: 4,
  },
  cardDescription: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 14,
  },
  presetRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  presetChip: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
    borderRadius: 12,
    alignItems: "center",
    borderWidth: 1,
  },
  presetText: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  inputRow: {
    flexDirection: "row",
    gap: 10,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    fontFamily: Fonts?.sans,
    fontSize: 15,
  },
  saveButton: {
    minHeight: 48,
    minWidth: 80,
    paddingHorizontal: 20,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    fontFamily: Fonts?.sans,
    fontSize: 14.5,
    fontWeight: "600",
  },
  inlineErrorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
  },
  inlineErrorText: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
    fontWeight: "500",
  },
  cryptoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 16,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  timelineList: {
    gap: 12,
    marginTop: 4,
  },
  timelineItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  timelineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
  },
  timelineContent: {
    flex: 1,
  },
  timelineTitle: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    fontWeight: "600",
  },
  timelineDesc: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 2,
  },
  cryptoTitle: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    fontWeight: "600",
  },
  cryptoSubtitle: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
    marginTop: 2,
    lineHeight: 18,
  },
  guideCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 16,
  },
  guideCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    marginRight: 8,
  },
  guideIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  guideTitle: {
    fontFamily: Fonts?.serif,
    fontSize: 16.5,
    fontWeight: "600",
  },
  guideSubtitle: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
    marginTop: 2,
  },
  logoutButton: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: 16,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  logoutButtonText: {
    fontFamily: Fonts?.sans,
    fontSize: 15,
    fontWeight: "600",
  },
});

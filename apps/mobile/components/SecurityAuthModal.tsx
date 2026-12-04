import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Fonts } from "../constants/theme";
import { useTheme } from "../hooks/use-theme-color";

export interface SecurityAuthModalProps {
  visible: boolean;
  title?: string;
  description?: string;
  biometricType?: string;
  hasBiometrics?: boolean;
  onRetryBiometrics?: () => Promise<void>;
  onVerifyPassword: (password: string) => Promise<boolean>;
  onCancel: () => void;
}

export function SecurityAuthModal({
  visible,
  title = "Verify Your Identity",
  description = "Confirm your password or biometric verification before relaxing biometric pulse protection.",
  biometricType = "Face ID",
  hasBiometrics = true,
  onRetryBiometrics,
  onVerifyPassword,
  onCancel,
}: SecurityAuthModalProps) {
  const { colors, paperShadow } = useTheme();

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorText, setErrorText] = useState("");

  if (!visible) return null;

  const handleClose = () => {
    setPassword("");
    setErrorText("");
    setIsVerifying(false);
    onCancel();
  };

  const handleVerify = async () => {
    if (!password.trim()) {
      setErrorText("Please enter your password.");
      return;
    }

    setIsVerifying(true);
    setErrorText("");
    try {
      const verified = await onVerifyPassword(password);
      if (verified) {
        setPassword("");
        setErrorText("");
      } else {
        setErrorText("Incorrect password. Please try again.");
      }
    } catch (err: any) {
      setErrorText(err.message || "Failed to verify password. Please try again.");
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={handleClose}
      statusBarTranslucent
      accessibilityViewIsModal={true}
    >
      <Pressable style={styles.overlay} onPress={handleClose}>
        <Pressable
          style={[
            styles.modalContainer,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
            paperShadow,
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View
            style={[
              styles.iconBadge,
              {
                backgroundColor: colors.primarySurface,
                borderColor: colors.primaryBorder,
              },
            ]}
          >
            <Ionicons name="shield-checkmark-outline" size={26} color={colors.primary} />
          </View>

          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.description, { color: colors.textMuted }]}>
            {description}
          </Text>

          {errorText ? (
            <View
              style={[
                styles.errorBox,
                {
                  backgroundColor: colors.dangerSurface,
                  borderColor: colors.dangerBorder,
                },
              ]}
            >
              <Ionicons name="alert-circle" size={16} color={colors.danger} />
              <Text style={[styles.errorText, { color: colors.danger }]}>{errorText}</Text>
            </View>
          ) : null}

          <View style={styles.inputWrap}>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBackground,
                  borderColor: errorText ? colors.danger : colors.border,
                  color: colors.text,
                },
              ]}
              placeholder="Account password"
              placeholderTextColor={colors.textSubtle}
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (errorText) setErrorText("");
              }}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isVerifying}
              returnKeyType="done"
              onSubmitEditing={handleVerify}
              accessibilityLabel="Account password"
            />
            <TouchableOpacity
              style={styles.eyeIcon}
              onPress={() => setShowPassword((prev) => !prev)}
              activeOpacity={0.7}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? "Hide password" : "Show password"}
            >
              <Ionicons
                name={showPassword ? "eye-off-outline" : "eye-outline"}
                size={20}
                color={colors.textMuted}
              />
            </TouchableOpacity>
          </View>

          {hasBiometrics && onRetryBiometrics ? (
            <TouchableOpacity
              style={[
                styles.retryBiometricBtn,
                {
                  borderColor: colors.primaryBorder,
                  backgroundColor: colors.primarySurface,
                },
              ]}
              onPress={async () => {
                setErrorText("");
                await onRetryBiometrics();
              }}
              disabled={isVerifying}
              activeOpacity={0.8}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={`Try ${biometricType} again`}
            >
              <Ionicons
                name={biometricType === "Face ID" ? "scan-outline" : "finger-print-outline"}
                size={18}
                color={colors.primary}
              />
              <Text style={[styles.retryBiometricText, { color: colors.primary }]}>
                Try {biometricType} Again
              </Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[
                styles.button,
                {
                  backgroundColor: colors.surfaceRaised,
                  borderColor: colors.border,
                  borderWidth: 1,
                },
              ]}
              onPress={handleClose}
              disabled={isVerifying}
              activeOpacity={0.75}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
            >
              <Text style={[styles.buttonText, { color: colors.text }]}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.button,
                { backgroundColor: colors.primary },
                isVerifying && { opacity: 0.7 },
              ]}
              onPress={handleVerify}
              disabled={isVerifying}
              activeOpacity={0.85}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Verify password"
            >
              {isVerifying ? (
                <ActivityIndicator color={colors.onPrimary} size="small" />
              ) : (
                <Text style={[styles.buttonText, { color: colors.onPrimary }]}>Verify</Text>
              )}
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(25, 22, 18, 0.56)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalContainer: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
  },
  iconBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },
  title: {
    fontFamily: Fonts?.serif,
    fontSize: 21,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 8,
  },
  description: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: "center",
    marginBottom: 18,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    width: "100%",
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  errorText: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    flex: 1,
  },
  inputWrap: {
    width: "100%",
    position: "relative",
    marginBottom: 12,
  },
  input: {
    width: "100%",
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingLeft: 14,
    paddingRight: 46,
    fontFamily: Fonts?.sans,
    fontSize: 15,
  },
  eyeIcon: {
    position: "absolute",
    right: 4,
    top: 2,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  retryBiometricBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    width: "100%",
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  retryBiometricText: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    fontWeight: "600",
  },
  buttonRow: {
    flexDirection: "row",
    width: "100%",
    gap: 12,
    marginTop: 4,
  },
  button: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  buttonText: {
    fontFamily: Fonts?.sans,
    fontSize: 14,
    fontWeight: "600",
  },
});

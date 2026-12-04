import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Fonts } from "../constants/theme";
import { useTheme } from "../hooks/use-theme-color";

export interface VaultGuideModalProps {
  visible: boolean;
  onClose: () => void;
}

interface GuideItem {
  question: string;
  answer: string;
  iconName: keyof typeof Ionicons.glyphMap;
}

const GUIDE_ITEMS: GuideItem[] = [
  {
    iconName: "lock-closed-outline",
    question: "Are recipients notified when I seal a letter?",
    answer:
      "Never. Your letters stay sealed and AES-256-GCM encrypted in your vault. Designated recipients are only contacted if your check-in cadence elapses without renewal.",
  },
  {
    iconName: "time-outline",
    question: "What happens if I am traveling or offline?",
    answer:
      "Before anything is sent, Last Words sends calm reminder emails at 14 days, 7 days, and 24 hours prior to release. One check-in immediately resets your full schedule.",
  },
  {
    iconName: "finger-print-outline",
    question: "How does Life Pulse confirmation work?",
    answer:
      "Tapping \"I'm Here · Confirm Pulse\" verifies your biometrics (if enabled) and renews your check-in timestamp in a moment.",
  },
  {
    iconName: "create-outline",
    question: "Can I revise or unseal a pending letter later?",
    answer:
      "Yes. While a letter remains sealed and pending, you may read, edit its message, change the recipient, adjust its custom delay rule, or remove it permanently.",
  },
  {
    iconName: "mail-outline",
    question: "How does delivery arrive for loved ones?",
    answer:
      "Recipients receive a quiet, verified Email carrying your subject line, your full letter, and an archival verification timestamp.",
  },
];

export function VaultGuideModal({ visible, onClose }: VaultGuideModalProps) {
  const { colors, paperShadow } = useTheme();

  if (!visible) return null;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      accessibilityViewIsModal={true}
    >
      <Pressable style={styles.overlay} onPress={onClose}>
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
          <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: colors.primarySurface,
                    borderColor: colors.primaryBorder,
                  },
                ]}
              >
                <Ionicons name="book-outline" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.text }]}>Stewardship Guide</Text>
                <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                  How your sealed letters stay protected
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={[styles.closeIconBtn, { backgroundColor: colors.surfaceRaised }]}
              onPress={onClose}
              activeOpacity={0.75}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Close guide"
            >
              <Ionicons name="close" size={20} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {GUIDE_ITEMS.map((item, index) => (
              <View
                key={item.question}
                style={[
                  styles.guideRow,
                  index < GUIDE_ITEMS.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.borderSubtle,
                    paddingBottom: 16,
                    marginBottom: 16,
                  },
                ]}
              >
                <View style={styles.questionRow}>
                  <Ionicons name={item.iconName} size={18} color={colors.primary} />
                  <Text style={[styles.questionText, { color: colors.text }]}>
                    {item.question}
                  </Text>
                </View>
                <Text style={[styles.answerText, { color: colors.textMuted }]}>
                  {item.answer}
                </Text>
              </View>
            ))}
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: colors.borderSubtle }]}>
            <TouchableOpacity
              style={[styles.doneButton, { backgroundColor: colors.primary }]}
              onPress={onClose}
              activeOpacity={0.85}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Close Stewardship Guide"
            >
              <Text style={[styles.doneButtonText, { color: colors.onPrimary }]}>Close Guide</Text>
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
    backgroundColor: "rgba(25, 22, 18, 0.54)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContainer: {
    width: "100%",
    maxWidth: 500,
    maxHeight: "86%",
    borderRadius: 20,
    borderWidth: 1,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: Fonts?.serif,
    fontSize: 19,
    fontWeight: "600",
  },
  subtitle: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
    marginTop: 1,
  },
  closeIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollBody: {
    flexShrink: 1,
  },
  scrollContent: {
    padding: 20,
  },
  guideRow: {
    gap: 6,
  },
  questionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  questionText: {
    fontFamily: Fonts?.serif,
    fontSize: 16,
    fontWeight: "600",
    flex: 1,
    lineHeight: 22,
  },
  answerText: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    lineHeight: 20,
    paddingLeft: 26,
  },
  footer: {
    padding: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  doneButton: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  doneButtonText: {
    fontFamily: Fonts?.sans,
    fontSize: 14,
    fontWeight: "600",
  },
});

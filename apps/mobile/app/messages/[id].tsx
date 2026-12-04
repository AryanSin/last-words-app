import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WaxSealMark } from "../../components/ArchivalMarks";
import { ConfirmModal } from "../../components/ConfirmModal";
import { Fonts } from "../../constants/theme";
import { useTheme } from "../../hooks/use-theme-color";
import { useDeleteMessage, useMessage } from "../../hooks/useMessages";
import { useResponsive } from "../../hooks/useResponsive";
import { letterMetaService } from "../../services/letterMetaService";
import { useAuthStore } from "../../store/useAuthStore";

export default function SealedLetterDetailScreen() {
  const { colors, paperShadow } = useTheme();
  const { isWide, formMaxWidth } = useResponsive();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const messageId = params.id ? Number(params.id) : null;

  const user = useAuthStore((s) => s.user);
  const { data: message, isLoading, error } = useMessage(messageId);
  const deleteMutation = useDeleteMessage();

  const [relationshipTag, setRelationshipTag] = useState<string | undefined>(undefined);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showRecipientPreview, setShowRecipientPreview] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useFocusEffect(
    useCallback(() => {
      if (!messageId) return;
      letterMetaService
        .getForMessage(String(messageId))
        .then((meta) => setRelationshipTag(meta?.relationshipTag));
    }, [messageId]),
  );

  const confirmDelete = async () => {
    if (!messageId) return;
    setDeleteError("");
    try {
      await deleteMutation.mutateAsync(messageId);
      await letterMetaService.removeForMessage(String(messageId));
      setShowDeleteModal(false);
      router.replace("/(tabs)/messages");
    } catch (err: any) {
      setShowDeleteModal(false);
      setDeleteError(err.message || "Could not remove this sealed letter.");
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textMuted }]}>
          Decrypting sealed letter…
        </Text>
      </SafeAreaView>
    );
  }

  if (error || !message) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorTitle, { color: colors.text }]}>Letter Not Found</Text>
        <Text style={[styles.loadingText, { color: colors.textMuted }]}>
          {(error as any)?.message || "This letter could not be opened."}
        </Text>
        <TouchableOpacity
          style={[styles.primaryBackBtn, { backgroundColor: colors.primary }]}
          onPress={() => router.back()}
        >
          <Text style={[styles.primaryBackBtnText, { color: colors.onPrimary }]}>
            Return to Vault
          </Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const isSent = message.status === "SENT";
  const isFailed = message.status === "FAILED";
  const isEditable = message.status === "PENDING";

  const statusLabel = isSent
    ? "Delivered"
    : isFailed
      ? "Attention Needed"
      : "Sealed · Encrypted";

  const statusColor = isSent
    ? colors.primary
    : isFailed
      ? colors.danger
      : colors.gold;

  const statusSurface = isSent
    ? colors.primarySurface
    : isFailed
      ? colors.dangerSurface
      : colors.goldSurface;

  const statusBorder = isSent
    ? colors.primaryBorder
    : isFailed
      ? colors.dangerBorder
      : colors.goldBorder;

  const createdDate = message.createdAt ? new Date(message.createdAt) : null;
  const sentDate = message.sentAt ? new Date(message.sentAt) : null;

  return (
    <SafeAreaView edges={["bottom"]} style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isWide && { maxWidth: formMaxWidth, alignSelf: "center", width: "100%" },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {deleteError ? (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: colors.dangerSurface, borderColor: colors.dangerBorder },
            ]}
          >
            <Ionicons name="alert-circle-outline" size={17} color={colors.danger} />
            <Text style={[styles.errorBannerText, { color: colors.danger }]}>
              {deleteError}
            </Text>
          </View>
        ) : null}

        {/* Stationery Letter Card */}
        <View
          style={[
            styles.letterCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
            paperShadow,
          ]}
        >
          <View style={styles.letterHeader}>
            <View style={{ flex: 1 }}>
              <View style={styles.badgeRow}>
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: statusSurface, borderColor: statusBorder },
                  ]}
                >
                  <Ionicons
                    name={
                      isSent
                        ? "checkmark-circle-outline"
                        : isFailed
                          ? "alert-circle-outline"
                          : "lock-closed-outline"
                    }
                    size={13}
                    color={statusColor}
                  />
                  <Text style={[styles.statusPillText, { color: statusColor }]}>
                    {statusLabel}
                  </Text>
                </View>

                {relationshipTag ? (
                  <View
                    style={[
                      styles.tagPill,
                      { backgroundColor: colors.surfaceRaised, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.tagPillText, { color: colors.textMuted }]}>
                      {relationshipTag}
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text style={[styles.recipientHeader, { color: colors.text }]}>
                To {message.recipientName || "Designated Recipient"}
              </Text>
              <Text style={[styles.recipientEmail, { color: colors.textMuted }]}>
                {message.recipientEmail || "No email"}
              </Text>
            </View>

            <WaxSealMark
              size={44}
              fill={statusColor}
              stroke={colors.border}
              innerColor="#FFFDF8"
            />
          </View>

          <View style={[styles.hairline, { backgroundColor: colors.borderSubtle }]} />

          <Text style={[styles.letterTitle, { color: colors.text }]}>
            {message.title || "Sealed Letter"}
          </Text>
          <Text style={[styles.letterContent, { color: colors.text }]}>
            {message.content}
          </Text>
        </View>

        {/* Recipient Email Simulation */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
            paperShadow,
          ]}
        >
          <TouchableOpacity
            style={styles.previewToggleRow}
            onPress={() => setShowRecipientPreview((p) => !p)}
            activeOpacity={0.75}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Toggle recipient dispatch preview"
            accessibilityState={{ expanded: showRecipientPreview }}
          >
            <View style={styles.previewLeft}>
              <Ionicons name="mail-open-outline" size={19} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>
                  Recipient Email Preview
                </Text>
                <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                  Exact layout delivered if your pulse lapses
                </Text>
              </View>
            </View>
            <Ionicons
              name={showRecipientPreview ? "chevron-up" : "chevron-down"}
              size={18}
              color={colors.textSubtle}
            />
          </TouchableOpacity>

          {showRecipientPreview && (
            <View
              style={[
                styles.previewEnvelope,
                { backgroundColor: colors.surfaceRaised, borderColor: colors.borderSubtle },
              ]}
            >
              <Text style={[styles.previewLine, { color: colors.textMuted }]}>
                From:{" "}
                <Text style={{ color: colors.text, fontWeight: "600" }}>
                  Last Words Dispatch Service
                </Text>
              </Text>
              <Text style={[styles.previewLine, { color: colors.textMuted }]}>
                To:{" "}
                <Text style={{ color: colors.text, fontWeight: "600" }}>
                  {message.recipientName || "Designated Recipient"} &lt;
                  {message.recipientEmail || "recipient@example.com"}&gt;
                </Text>
              </Text>
              <Text style={[styles.previewLine, { color: colors.textMuted }]}>
                Subject:{" "}
                <Text style={{ color: colors.primary, fontWeight: "600" }}>
                  {message.title || `Personal Letter from ${user?.name || "Your Designated Contact"}`}
                </Text>
              </Text>
              <View style={[styles.hairline, { backgroundColor: colors.border }]} />
              <Text style={[styles.previewBodyText, { color: colors.text }]}>
                {message.content}
              </Text>
            </View>
          )}
        </View>

        {/* Trigger & Timestamps */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
            paperShadow,
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 12 }]}>
            Release Rules & Timestamps
          </Text>

          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: colors.textMuted }]}>
              Delivery Rule
            </Text>
            <Text style={[styles.detailValue, { color: colors.text }]}>
              {message.triggerAfterDays
                ? `${message.triggerAfterDays} days (custom rule)`
                : `Account cadence (${user?.defaultTriggerAfterDays || 30} days)`}
            </Text>
          </View>

          <View style={[styles.detailDivider, { backgroundColor: colors.borderSubtle }]} />

          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: colors.textMuted }]}>
              Sealed On
            </Text>
            <Text style={[styles.detailValue, { color: colors.text }]}>
              {createdDate
                ? `${createdDate.toLocaleDateString()} · ${createdDate.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`
                : "N/A"}
            </Text>
          </View>

          {sentDate && (
            <>
              <View style={[styles.detailDivider, { backgroundColor: colors.borderSubtle }]} />
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.textMuted }]}>
                  Delivered On
                </Text>
                <Text style={[styles.detailValue, { color: colors.primary }]}>
                  {sentDate.toLocaleDateString()} ·{" "}
                  {sentDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </Text>
              </View>
            </>
          )}
        </View>

        {/* Delivery Audit Log (when present) */}
        {message.deliveryEvents && message.deliveryEvents.length > 0 && (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
              paperShadow,
            ]}
          >
            <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 12 }]}>
              Delivery Record
            </Text>
            {message.deliveryEvents.map((evt, idx) => (
              <View
                key={evt.id || idx}
                style={[
                  styles.eventRow,
                  idx < message.deliveryEvents!.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.borderSubtle,
                    paddingBottom: 12,
                    marginBottom: 12,
                  },
                ]}
              >
                <View style={styles.eventTop}>
                  <Text style={[styles.eventRecipient, { color: colors.text }]}>
                    {evt.recipient}
                  </Text>
                  <Text
                    style={[
                      styles.eventStatus,
                      { color: evt.success ? colors.primary : colors.danger },
                    ]}
                  >
                    {evt.success ? "Delivered" : "Failed"}
                  </Text>
                </View>
                {evt.error ? (
                  <Text style={[styles.eventError, { color: colors.danger }]}>
                    {evt.error}
                  </Text>
                ) : null}
                <Text style={[styles.eventTime, { color: colors.textSubtle }]}>
                  {new Date(evt.createdAt).toLocaleString()}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Action Row */}
        <View style={styles.actionRow}>
          {isEditable && (
            <TouchableOpacity
              style={[styles.editBtn, { backgroundColor: colors.primary }]}
              onPress={() => router.push(`/messages/${message.id}/edit`)}
              activeOpacity={0.85}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Edit Letter"
            >
              <Ionicons name="create-outline" size={18} color={colors.onPrimary} />
              <Text style={[styles.editBtnText, { color: colors.onPrimary }]}>
                Edit Letter
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[
              styles.deleteBtn,
              {
                backgroundColor: colors.dangerSurface,
                borderColor: colors.dangerBorder,
              },
              !isEditable && { flex: 1 },
            ]}
            onPress={() => setShowDeleteModal(true)}
            disabled={deleteMutation.isPending}
            activeOpacity={0.8}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Delete Letter"
          >
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
            <Text style={[styles.deleteBtnText, { color: colors.danger }]}>
              Delete Letter
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <ConfirmModal
        visible={showDeleteModal}
        title="Remove Sealed Letter?"
        message="This sealed letter will be permanently deleted from your vault and cannot be recovered."
        confirmText="Remove Letter"
        cancelText="Keep Sealed"
        isDestructive={true}
        isLoading={deleteMutation.isPending}
        iconName="trash-outline"
        onConfirm={confirmDelete}
        onCancel={() => setShowDeleteModal(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  errorTitle: {
    fontFamily: Fonts?.serif,
    fontSize: 21,
    fontWeight: "600",
  },
  loadingText: {
    fontFamily: Fonts?.sans,
    fontSize: 14,
    textAlign: "center",
  },
  primaryBackBtn: {
    minHeight: 48,
    paddingHorizontal: 22,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  primaryBackBtnText: {
    fontFamily: Fonts?.sans,
    fontSize: 14.5,
    fontWeight: "600",
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 48,
    gap: 16,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  errorBannerText: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    flex: 1,
  },
  letterCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 22,
  },
  letterHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillText: {
    fontFamily: Fonts?.sans,
    fontSize: 11.5,
    fontWeight: "600",
  },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  tagPillText: {
    fontFamily: Fonts?.sans,
    fontSize: 11.5,
    fontWeight: "600",
  },
  recipientHeader: {
    fontFamily: Fonts?.serif,
    fontSize: 20,
    fontWeight: "600",
  },
  recipientEmail: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    marginTop: 2,
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 16,
  },
  letterTitle: {
    fontFamily: Fonts?.serif,
    fontSize: 21,
    fontWeight: "600",
    marginBottom: 10,
  },
  letterContent: {
    fontFamily: Fonts?.serif,
    fontSize: 16.5,
    lineHeight: 27,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
  },
  previewToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
  },
  previewLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  cardTitle: {
    fontFamily: Fonts?.serif,
    fontSize: 17,
    fontWeight: "600",
  },
  cardSub: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
    marginTop: 2,
  },
  previewEnvelope: {
    marginTop: 14,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  previewLine: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
  },
  previewBodyText: {
    fontFamily: Fonts?.serif,
    fontSize: 15,
    lineHeight: 23,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  detailLabel: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
  },
  detailValue: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    fontWeight: "600",
    textAlign: "right",
    flexShrink: 1,
  },
  detailDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 12,
  },
  eventRow: {
    gap: 4,
  },
  eventTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  eventRecipient: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    fontWeight: "600",
  },
  eventStatus: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
    fontWeight: "600",
  },
  eventError: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
  },
  eventTime: {
    fontFamily: Fonts?.sans,
    fontSize: 12,
  },
  actionRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 4,
  },
  editBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  editBtnText: {
    fontFamily: Fonts?.sans,
    fontSize: 15,
    fontWeight: "600",
  },
  deleteBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  deleteBtnText: {
    fontFamily: Fonts?.sans,
    fontSize: 15,
    fontWeight: "600",
  },
});

import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WaxSealMark } from "../../components/ArchivalMarks";
import { ConfirmModal } from "../../components/ConfirmModal";
import { VaultGuideModal } from "../../components/VaultGuideModal";
import { VaultMessageCard } from "../../components/VaultMessageCard";
import { Fonts } from "../../constants/theme";
import { useTheme } from "../../hooks/use-theme-color";
import { MessageItem, useDeleteMessage, useMessages } from "../../hooks/useMessages";
import { useResponsive } from "../../hooks/useResponsive";
import { LetterLocalMeta, letterMetaService } from "../../services/letterMetaService";
import { useAuthStore } from "../../store/useAuthStore";

type FilterTab = "ALL" | "SEALED" | "DELIVERED";

export default function SealedLettersVaultScreen() {
  const { colors, paperShadow } = useTheme();
  const { isWide, width } = useResponsive();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const { data, isLoading, isRefetching, refetch } = useMessages(1, 50);
  const deleteMutation = useDeleteMessage();

  const [metaMap, setMetaMap] = useState<Record<string, LetterLocalMeta>>({});
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [deleteError, setDeleteError] = useState("");

  useFocusEffect(
    useCallback(() => {
      letterMetaService.getAll().then(setMetaMap);
    }, []),
  );

  const rawMessages = useMemo(() => data?.messages ?? [], [data?.messages]);

  const filteredMessages = useMemo(() => {
    let list = rawMessages;

    if (activeTab === "SEALED") {
      list = list.filter((m) => m.status === "PENDING");
    } else if (activeTab === "DELIVERED") {
      list = list.filter((m) => m.status === "SENT" || m.status === "FAILED");
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((m) => {
        const tag = metaMap[String(m.id)]?.relationshipTag || "";
        return (
          (m.title && m.title.toLowerCase().includes(q)) ||
          (m.recipientName && m.recipientName.toLowerCase().includes(q)) ||
          (m.recipientEmail && m.recipientEmail.toLowerCase().includes(q)) ||
          tag.toLowerCase().includes(q)
        );
      });
    }

    return list;
  }, [rawMessages, activeTab, searchQuery, metaMap]);

  const confirmDelete = async () => {
    if (deleteTargetId === null) return;
    setDeleteError("");
    const id = deleteTargetId;
    try {
      await deleteMutation.mutateAsync(id);
      await letterMetaService.removeForMessage(String(id));
      setMetaMap((prev) => {
        const next = { ...prev };
        delete next[String(id)];
        return next;
      });
      setDeleteTargetId(null);
    } catch (err: any) {
      setDeleteTargetId(null);
      setDeleteError(err.message || "Could not remove this sealed letter.");
    }
  };

  const sealedCount = rawMessages.filter((m) => m.status === "PENDING").length;
  const deliveredCount = rawMessages.filter((m) => m.status !== "PENDING").length;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.headerShell, isWide && styles.headerShellWide]}>
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.screenTitle, { color: colors.text }]}>
              Sealed Letters
            </Text>
            <Text style={[styles.screenSub, { color: colors.textMuted }]}>
              {sealedCount} sealed · Encrypted until your pulse check-in lapses
            </Text>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[
                styles.iconBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
              onPress={() => setShowGuideModal(true)}
              activeOpacity={0.75}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Stewardship guide"
            >
              <Ionicons name="book-outline" size={19} color={colors.text} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.composeBtn, { backgroundColor: colors.primary }]}
              onPress={() => router.push("/messages/create")}
              activeOpacity={0.85}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Compose sealed letter"
            >
              <Ionicons name="add" size={19} color={colors.onPrimary} />
              <Text style={[styles.composeBtnText, { color: colors.onPrimary }]}>
                New Letter
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Quiet Search Field */}
        <View
          style={[
            styles.searchField,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Ionicons name="search-outline" size={18} color={colors.textSubtle} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search recipient, subject, or relationship tag…"
            placeholderTextColor={colors.textSubtle}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search sealed letters"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              style={styles.clearBtn}
              onPress={() => setSearchQuery("")}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Ionicons name="close-circle" size={18} color={colors.textSubtle} />
            </TouchableOpacity>
          )}
        </View>

        {/* Filter Tabs */}
        <View
          style={[
            styles.filterBar,
            { backgroundColor: colors.surfaceRaised, borderColor: colors.borderSubtle },
          ]}
        >
          {(
            [
              { key: "ALL", label: `All (${rawMessages.length})` },
              { key: "SEALED", label: `Sealed (${sealedCount})` },
              { key: "DELIVERED", label: `Dispatched (${deliveredCount})` },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[
                  styles.filterChip,
                  active && {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1,
                  },
                ]}
                onPress={() => setActiveTab(tab.key)}
                activeOpacity={0.75}
                accessible={true}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? colors.text : colors.textMuted },
                    active && { fontWeight: "700" },
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {deleteError ? (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: colors.dangerSurface, borderColor: colors.dangerBorder },
            ]}
          >
            <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
            <Text style={[styles.errorBannerText, { color: colors.danger }]}>
              {deleteError}
            </Text>
          </View>
        ) : null}
      </View>

      {isLoading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textMuted }]}>
            Gathering sealed envelopes…
          </Text>
        </View>
      ) : (
        <FlatList<MessageItem>
          data={filteredMessages}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <VaultMessageCard
              item={item}
              relationshipTag={metaMap[String(item.id)]?.relationshipTag}
              defaultThresholdDays={user?.defaultTriggerAfterDays || 30}
              onPress={() => router.push(`/messages/${item.id}`)}
              onEdit={() => router.push(`/messages/${item.id}/edit`)}
              onDelete={() => setDeleteTargetId(item.id)}
              isDeleting={deleteMutation.isPending && deleteTargetId === item.id}
            />
          )}
          contentContainerStyle={[
            styles.listContent,
            isWide && styles.listContentWide,
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                refetch();
                letterMetaService.getAll().then(setMetaMap);
              }}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
                paperShadow,
              ]}
            >
              <WaxSealMark
                size={52}
                fill={colors.gold}
                stroke={colors.goldBorder}
                innerColor="#FFFDF8"
              />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                {searchQuery ? "No Matching Letters" : "Your Vault Holds No Letters Yet"}
              </Text>
              <Text style={[styles.emptyDesc, { color: colors.textMuted }]}>
                {searchQuery
                  ? "Try clearing your search or switching tabs above."
                  : "Write confidential notes, practical instructions, or personal keepsakes for loved ones. Every letter remains sealed and encrypted unless your check-in cadence lapses."}
              </Text>

              {searchQuery ? (
                <TouchableOpacity
                  style={[styles.primaryEmptyBtn, { backgroundColor: colors.primary }]}
                  onPress={() => setSearchQuery("")}
                  activeOpacity={0.85}
                  accessible={true}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                >
                  <Text style={[styles.primaryEmptyBtnText, { color: colors.onPrimary }]}>
                    Clear Search
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.emptyActionsRow}>
                  <TouchableOpacity
                    style={[styles.primaryEmptyBtn, { backgroundColor: colors.primary }]}
                    onPress={() => router.push("/messages/create")}
                    activeOpacity={0.85}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Compose your first sealed letter"
                  >
                    <Text style={[styles.primaryEmptyBtnText, { color: colors.onPrimary }]}>
                      Compose First Letter
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.secondaryEmptyBtn,
                      { backgroundColor: colors.surfaceRaised, borderColor: colors.border },
                    ]}
                    onPress={() => setShowGuideModal(true)}
                    activeOpacity={0.75}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="How stewardship works"
                  >
                    <Text style={[styles.secondaryEmptyBtnText, { color: colors.text }]}>
                      How It Works
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          }
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* Confirm Removal Modal */}
      <ConfirmModal
        visible={deleteTargetId !== null}
        title="Remove Sealed Letter?"
        message="This letter will be permanently removed from your encrypted vault and will never be delivered."
        confirmText="Remove Letter"
        cancelText="Keep Sealed"
        isDestructive={true}
        isLoading={deleteMutation.isPending}
        iconName="trash-outline"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTargetId(null)}
      />

      <VaultGuideModal
        visible={showGuideModal}
        onClose={() => setShowGuideModal(false)}
      />

      {/* Keep reference to viewport width consistent for future grid expansion */}
      {width < 0 ? null : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerShell: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 12,
  },
  headerShellWide: {
    maxWidth: 840,
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: 24,
    paddingTop: 22,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  screenTitle: {
    fontFamily: Fonts?.serif,
    fontSize: 27,
    fontWeight: "600",
    lineHeight: 32,
  },
  screenSub: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  composeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 15,
    borderRadius: 22,
  },
  composeBtnText: {
    fontFamily: Fonts?.sans,
    fontSize: 13.5,
    fontWeight: "600",
  },
  searchField: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingLeft: 14,
    paddingRight: 8,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts?.sans,
    fontSize: 14.5,
    paddingVertical: 10,
  },
  clearBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBar: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  filterChip: {
    flex: 1,
    minHeight: 40,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  filterChipText: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    fontWeight: "500",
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
    fontSize: 13,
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
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 120,
  },
  listContentWide: {
    maxWidth: 840,
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: 24,
  },
  emptyCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 28,
    alignItems: "center",
    marginTop: 14,
  },
  emptyTitle: {
    fontFamily: Fonts?.serif,
    fontSize: 21,
    fontWeight: "600",
    marginTop: 16,
    textAlign: "center",
  },
  emptyDesc: {
    fontFamily: Fonts?.sans,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 8,
    maxWidth: 420,
  },
  emptyActionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
    marginTop: 22,
  },
  primaryEmptyBtn: {
    minHeight: 48,
    paddingHorizontal: 22,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryEmptyBtnText: {
    fontFamily: Fonts?.sans,
    fontSize: 14.5,
    fontWeight: "600",
  },
  secondaryEmptyBtn: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryEmptyBtnText: {
    fontFamily: Fonts?.sans,
    fontSize: 14.5,
    fontWeight: "600",
  },
});

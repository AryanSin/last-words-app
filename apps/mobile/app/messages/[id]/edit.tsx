import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LetterComposerForm } from "../../../components/LetterComposerForm";
import { Fonts } from "../../../constants/theme";
import { useTheme } from "../../../hooks/use-theme-color";
import { useMessage, useUpdateMessage } from "../../../hooks/useMessages";
import { letterMetaService } from "../../../services/letterMetaService";
import { useAuthStore } from "../../../store/useAuthStore";

export default function EditMessageScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const messageId = params.id ? Number(params.id) : null;

  const user = useAuthStore((s) => s.user);
  const { data: message, isLoading, error } = useMessage(messageId);
  const updateMutation = useUpdateMessage();

  const [initialTag, setInitialTag] = useState<string | undefined>(undefined);
  const [metaLoaded, setMetaLoaded] = useState(!messageId);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSealed, setIsSealed] = useState(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!messageId) {
      return;
    }
    let active = true;
    letterMetaService
      .getForMessage(String(messageId))
      .then((meta) => {
        if (active) setInitialTag(meta?.relationshipTag);
      })
      .finally(() => {
        if (active) setMetaLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [messageId]);

  if (isLoading || !metaLoaded) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textMuted }]}>
          Unsealing draft for editing…
        </Text>
      </SafeAreaView>
    );
  }

  if (error || !message || !messageId) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorHeading, { color: colors.text }]}>
          Letter Unavailable
        </Text>
        <Text style={[styles.loadingText, { color: colors.textMuted }]}>
          {(error as any)?.message || "Could not load this sealed letter."}
        </Text>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.primary }]}
          onPress={() => router.back()}
        >
          <Text style={[styles.backBtnText, { color: colors.onPrimary }]}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const handleSubmit = async (values: {
    title?: string;
    content: string;
    recipientName?: string;
    recipientEmail: string;
    triggerAfterDays?: number;
    relationshipTag?: string;
  }) => {
    try {
      await updateMutation.mutateAsync({
        id: messageId,
        body: {
          title: values.title ?? "",
          content: values.content,
          recipientName: values.recipientName ?? "",
          recipientEmail: values.recipientEmail,
          deliveryChannel: "EMAIL",
          triggerAfterDays: values.triggerAfterDays,
        },
      });

      await letterMetaService.setTag(String(messageId), values.relationshipTag);

      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => {},
        );
      }

      setIsSealed(true);
      redirectTimerRef.current = setTimeout(() => {
        router.replace(`/messages/${messageId}`);
      }, 700);
    } catch (err: any) {
      setErrorMessage(
        err.message || "Could not re-seal changes. Please try again.",
      );
    }
  };

  return (
    <SafeAreaView
      edges={["bottom"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <LetterComposerForm
        mode="edit"
        initialValues={{
          title: message.title || "",
          content: message.content || "",
          recipientName: message.recipientName || "",
          recipientEmail: message.recipientEmail || "",
          triggerDays: message.triggerAfterDays
            ? String(message.triggerAfterDays)
            : "",
          relationshipTag: initialTag,
        }}
        accountDefaultDays={user?.defaultTriggerAfterDays || 30}
        senderName={user?.name}
        isSubmitting={updateMutation.isPending}
        isSealed={isSealed}
        serverError={errorMessage}
        onClearServerError={() => setErrorMessage("")}
        onSubmit={handleSubmit}
        onCancel={() => router.back()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  errorHeading: {
    fontFamily: Fonts?.serif,
    fontSize: 20,
    fontWeight: "600",
  },
  loadingText: {
    fontFamily: Fonts?.sans,
    fontSize: 14,
    textAlign: "center",
  },
  backBtn: {
    minHeight: 48,
    paddingHorizontal: 22,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  backBtnText: {
    fontFamily: Fonts?.sans,
    fontSize: 14,
    fontWeight: "600",
  },
});

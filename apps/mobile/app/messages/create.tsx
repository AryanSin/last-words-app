import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LetterComposerForm } from "../../components/LetterComposerForm";
import { useTheme } from "../../hooks/use-theme-color";
import { useCreateMessage } from "../../hooks/useMessages";
import { letterMetaService } from "../../services/letterMetaService";
import { useAuthStore } from "../../store/useAuthStore";

export default function CreateMessageScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const createMutation = useCreateMessage();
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

  const handleSubmit = async (values: {
    title?: string;
    content: string;
    recipientName?: string;
    recipientEmail: string;
    triggerAfterDays?: number;
    relationshipTag?: string;
  }) => {
    try {
      const created = await createMutation.mutateAsync({
        title: values.title,
        content: values.content,
        recipientName: values.recipientName,
        recipientEmail: values.recipientEmail,
        deliveryChannel: "EMAIL",
        triggerAfterDays: values.triggerAfterDays,
      });

      if (created?.id && values.relationshipTag) {
        await letterMetaService.setTag(String(created.id), values.relationshipTag);
      }

      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => {},
        );
      }

      setIsSealed(true);
      redirectTimerRef.current = setTimeout(() => {
        router.replace("/(tabs)/messages");
      }, 700);
    } catch (err: any) {
      setErrorMessage(
        err.message || "Could not seal and store your letter. Please try again.",
      );
    }
  };

  return (
    <SafeAreaView
      edges={["bottom"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <LetterComposerForm
        mode="create"
        accountDefaultDays={user?.defaultTriggerAfterDays || 30}
        senderName={user?.name}
        isSubmitting={createMutation.isPending}
        isSealed={isSealed}
        serverError={errorMessage}
        onClearServerError={() => setErrorMessage("")}
        onSubmit={handleSubmit}
        onCancel={() => router.back()}
      />
    </SafeAreaView>
  );
}

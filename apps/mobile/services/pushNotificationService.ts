import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api } from "./apiClient";

const PUSH_TOKEN_KEY = "lastwords_device_push_token";
export const INACTIVITY_REMINDERS_CHANNEL_ID = "inactivity-reminders";

let inFlightSync: Promise<void> | null = null;

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export function isExpoPushToken(token: string | null | undefined): token is string {
  if (!token) return false;
  return token.startsWith("ExponentPushToken[") || token.startsWith("ExpoPushToken[");
}

async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android") return;

  await Notifications.setNotificationChannelAsync(INACTIVITY_REMINDERS_CHANNEL_ID, {
    name: "Inactivity & Check-In Reminders",
    description: "Urgent alerts reminding you to check in before vault messages dispatch.",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#0EA5E9",
    sound: "default",
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
}

async function requestPushPermissions(): Promise<boolean> {
  if (Platform.OS === "web" || !Device.isDevice) {
    return false;
  }

  await ensureAndroidNotificationChannel();

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  return finalStatus === "granted";
}

function getEasProjectId(): string | undefined {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId ??
    undefined
  );
}

/**
 * Requests notification permissions and fetches a real Expo push token (`ExponentPushToken[...]`).
 * Returns `null` on web, simulators, denied permissions, or when native push setup is unavailable.
 */
export async function getOrGenerateDeviceToken(): Promise<string | null> {
  try {
    const hasPermission = await requestPushPermissions();
    if (!hasPermission) {
      if (__DEV__ && Platform.OS !== "web") {
        console.warn(
          "[Push] Skipping push registration: notification permission denied or running on simulator/emulator.",
        );
      }
      return null;
    }

    const projectId = getEasProjectId();
    const tokenResult = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    const expoToken = tokenResult?.data;

    if (!isExpoPushToken(expoToken)) {
      if (__DEV__) {
        console.warn("[Push] Received unexpected push token format:", expoToken);
      }
      return null;
    }

    const previousToken = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    if (previousToken && previousToken !== expoToken) {
      // Remove legacy fake/rotated token from backend before saving the active Expo token
      api.user.removePushToken(previousToken).catch(() => {});
    }

    await AsyncStorage.setItem(PUSH_TOKEN_KEY, expoToken);
    return expoToken;
  } catch (err) {
    if (__DEV__) {
      console.warn(
        "[Push] Failed to obtain Expo push token (check FCM google-services.json / native rebuild):",
        err,
      );
    }
    return null;
  }
}

export async function syncPushTokenWithBackend(): Promise<void> {
  if (inFlightSync) {
    return inFlightSync;
  }

  inFlightSync = (async () => {
    try {
      const token = await getOrGenerateDeviceToken();
      if (token) {
        await api.user.registerPushToken(token, Platform.OS);
      }
    } catch {
      // Silently ignore background sync failures so auth flows are never blocked
    } finally {
      inFlightSync = null;
    }
  })();

  return inFlightSync;
}

export async function unregisterPushTokenFromBackend(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    if (token) {
      await api.user.removePushToken(token);
      await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
    }
  } catch {}
}

/**
 * Registers foreground/tap notification listeners and token rotation sync.
 * Returns a cleanup callback for React unmount.
 */
export function registerPushNotificationListeners(
  onNotificationTap?: (data: Record<string, unknown>) => void,
): () => void {
  if (Platform.OS === "web") {
    return () => {};
  }

  const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = (response.notification.request.content.data || {}) as Record<string, unknown>;
    onNotificationTap?.(data);
  });

  const tokenSub = Notifications.addPushTokenListener(() => {
    syncPushTokenWithBackend().catch(() => {});
  });

  // Handle cold-start notification launch if app was opened by tapping a reminder
  Notifications.getLastNotificationResponseAsync()
    .then((lastResponse) => {
      if (lastResponse) {
        const data = (lastResponse.notification.request.content.data || {}) as Record<
          string,
          unknown
        >;
        onNotificationTap?.(data);
      }
    })
    .catch(() => {});

  return () => {
    responseSub.remove();
    tokenSub.remove();
  };
}

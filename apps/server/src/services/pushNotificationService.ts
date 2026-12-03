import prisma from "../config/prisma";
import redis from "../config/redis";
import { logger } from "../utils/loggers";

export interface PushNotificationPayload {
  title: string;
  body: string;
  data?: Record<string, any>;
  sound?: "default" | null;
  badge?: number;
  channelId?: string;
  priority?: "default" | "normal" | "high";
}

export interface PushSendResult {
  token: string;
  status: "ok" | "error";
  message?: string;
}

const isExpoPushToken = (token: string): boolean =>
  token.startsWith("ExponentPushToken[") || token.startsWith("ExpoPushToken[");

class PushNotificationService {
  private readonly EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
  private readonly DEFAULT_CHANNEL_ID = "inactivity-reminders";

  /**
   * Register or update a device push token for a user.
   */
  async registerDeviceToken(
    userId: number,
    token: string,
    platform: string = "mobile",
  ) {
    const existing = await prisma.deviceToken.findUnique({
      where: { token },
    });

    if (existing) {
      if (existing.userId !== userId || existing.platform !== platform) {
        return prisma.deviceToken.update({
          where: { token },
          data: { userId, platform, updatedAt: new Date() },
        });
      }
      return existing;
    }

    return prisma.deviceToken.create({
      data: {
        userId,
        token,
        platform,
      },
    });
  }

  /**
   * Remove a registered device token (e.g. on logout).
   */
  async removeDeviceToken(userId: number, token: string) {
    return prisma.deviceToken.deleteMany({
      where: {
        userId,
        token,
      },
    });
  }

  /**
   * Get all registered push tokens for a user.
   */
  async getUserDeviceTokens(userId: number): Promise<string[]> {
    const devices = await prisma.deviceToken.findMany({
      where: { userId },
      select: { token: true },
    });
    return devices.map((d) => d.token);
  }

  /**
   * Send push notification to a batch of tokens.
   */
  async sendPushNotification(
    tokens: string[],
    payload: PushNotificationPayload,
  ): Promise<PushSendResult[]> {
    if (!tokens || tokens.length === 0) {
      return [];
    }

    const uniqueTokens = Array.from(new Set(tokens.filter(Boolean)));
    const results: PushSendResult[] = [];

    // Separate Expo tokens from mock/dev tokens
    const expoTokens = uniqueTokens.filter(isExpoPushToken);
    const mockTokens = uniqueTokens.filter((t) => !isExpoPushToken(t));

    // 1. Process Expo tokens via HTTP API if any
    if (expoTokens.length > 0) {
      const invalidTokens: string[] = [];
      try {
        const messages = expoTokens.map((to) => ({
          to,
          sound: payload.sound === undefined ? "default" : payload.sound,
          title: payload.title,
          body: payload.body,
          data: payload.data || {},
          badge: payload.badge,
          channelId: payload.channelId || this.DEFAULT_CHANNEL_ID,
          priority: payload.priority || "high",
        }));

        const headers: Record<string, string> = {
          Accept: "application/json",
          "Accept-encoding": "gzip, deflate",
          "Content-Type": "application/json",
        };
        const expoAccessToken = process.env.EXPO_ACCESS_TOKEN?.trim();
        if (expoAccessToken) {
          headers.Authorization = `Bearer ${expoAccessToken}`;
        }

        const response = await fetch(this.EXPO_PUSH_URL, {
          method: "POST",
          headers,
          body: JSON.stringify(messages),
          signal: AbortSignal.timeout(8000),
        });

        const data: any = await response.json().catch(() => ({}));
        if (!response.ok || !Array.isArray(data?.data)) {
          const apiError =
            data?.errors?.[0]?.message ||
            data?.error ||
            response.statusText ||
            `HTTP ${response.status}`;
          logger.error(
            `[PushService] Expo Push API rejected request (${response.status}): ${apiError}`,
          );
          expoTokens.forEach((token) => {
            results.push({ token, status: "error", message: String(apiError) });
          });
        } else {
          data.data.forEach((ticket: any, idx: number) => {
            const token = expoTokens[idx];
            if (!token) return;

            if (ticket?.status === "ok") {
              results.push({ token, status: "ok" });
            } else {
              const ticketErr =
                ticket?.details?.error || ticket?.message || "Unknown Expo push ticket error";
              logger.warn(`[PushService] Expo ticket error for token ${token}: ${ticketErr}`);
              results.push({
                token,
                status: "error",
                message: ticket?.message || ticket?.details?.error || "Expo push error",
              });
              if (ticket?.details?.error === "DeviceNotRegistered") {
                invalidTokens.push(token);
              }
            }
          });
        }
      } catch (err: any) {
        logger.error("[PushService] Failed sending to Expo Push API:", err);
        expoTokens.forEach((token) => {
          results.push({ token, status: "error", message: err?.message || String(err) });
        });
      }

      if (invalidTokens.length > 0) {
        try {
          await prisma.deviceToken.deleteMany({
            where: { token: { in: invalidTokens } },
          });
          logger.info(
            `[PushService] Removed ${invalidTokens.length} unregistered Expo device token(s).`,
          );
        } catch (cleanupErr) {
          logger.warn("[PushService] Failed cleaning up unregistered tokens:", cleanupErr);
        }
      }
    }

    // 2. Process Mock / Dev tokens (and save to redis for verification / testing)
    if (mockTokens.length > 0 && process.env.NODE_ENV === "production") {
      logger.warn(
        `[PushService] Encountered ${mockTokens.length} non-Expo device token(s) in production. These devices will not receive real push notifications until updated to register ExponentPushToken[...] tokens.`,
      );
    }

    for (const token of mockTokens) {
      const mockLog = {
        token,
        title: payload.title,
        body: payload.body,
        data: payload.data,
        sentAt: new Date().toISOString(),
      };

      console.log(`\n================== [PUSH NOTIFICATION DEV MOCK] ==================`);
      console.log(`To Device Token: ${token}`);
      console.log(`Title: ${payload.title}`);
      console.log(`Body: ${payload.body}`);
      console.log(`Data: ${JSON.stringify(payload.data || {})}`);
      console.log(`==================================================================\n`);

      try {
        await redis.lpush("dev:push_notifications", JSON.stringify(mockLog));
        await redis.ltrim("dev:push_notifications", 0, 99); // keep last 100
      } catch {}

      results.push({ token, status: "ok" });
    }

    return results;
  }
}

export const pushNotificationService = new PushNotificationService();
export default pushNotificationService;

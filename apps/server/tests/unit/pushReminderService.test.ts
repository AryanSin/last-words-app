import { afterEach, describe, expect, it, vi } from "vitest";
import prisma from "../../src/config/prisma";
import { pushNotificationService } from "../../src/services/pushNotificationService";
import {
  evaluateUserReminder,
  runPushReminderService,
} from "../../src/services/pushReminderService";

describe("pushReminderService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("evaluateUserReminder", () => {
    it("selects FINAL_GRACE, URGENT_7D, and ADVANCE_14D tiers accurately", () => {
      const grace = evaluateUserReminder({
        daysPassed: 29,
        minDaysRemaining: 1,
        pendingMessageCount: 2,
        hoursSinceLastReminder: Infinity,
      });
      expect(grace?.kind).toBe("INACTIVITY_WARNING");
      expect(grace?.payload.data?.tier).toBe("FINAL_GRACE");

      const urgent = evaluateUserReminder({
        daysPassed: 25,
        minDaysRemaining: 5,
        pendingMessageCount: 1,
        hoursSinceLastReminder: Infinity,
      });
      expect(urgent?.kind).toBe("INACTIVITY_WARNING");
      expect(urgent?.payload.data?.tier).toBe("URGENT_7D");

      const advance = evaluateUserReminder({
        daysPassed: 18,
        minDaysRemaining: 12,
        pendingMessageCount: 1,
        hoursSinceLastReminder: Infinity,
      });
      expect(advance?.kind).toBe("INACTIVITY_WARNING");
      expect(advance?.payload.data?.tier).toBe("ADVANCE_14D");
    });

    it("enforces cooldowns so repeated cron runs do not spam", () => {
      expect(
        evaluateUserReminder({
          daysPassed: 25,
          minDaysRemaining: 5,
          pendingMessageCount: 1,
          hoursSinceLastReminder: 12,
        }),
      ).toBeNull();

      expect(
        evaluateUserReminder({
          daysPassed: 6,
          minDaysRemaining: 300,
          pendingMessageCount: 1,
          hoursSinceLastReminder: 47,
        })?.kind,
      ).toBe("HEARTBEAT_REMINDER");
    });
  });

  describe("runPushReminderService", () => {
    it("only increments sent counts and lastReminderSentAt when push delivery succeeds", async () => {
      const sixDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);

      vi.spyOn(prisma.user, "findMany").mockResolvedValue([
        {
          id: 1,
          name: "Failed User",
          lastLoginAt: sixDaysAgo,
          lastReminderSentAt: null,
          defaultTriggerAfterDays: 30,
          deviceTokens: [{ token: "ExponentPushToken[bad]" }],
          messages: [],
        },
        {
          id: 2,
          name: "Healthy User",
          lastLoginAt: sixDaysAgo,
          lastReminderSentAt: null,
          defaultTriggerAfterDays: 30,
          deviceTokens: [{ token: "ExponentPushToken[good]" }],
          messages: [],
        },
      ] as any);

      const userUpdateSpy = vi.spyOn(prisma.user, "update").mockResolvedValue({} as any);
      const jobCreateSpy = vi.spyOn(prisma.jobExecution, "create").mockResolvedValue({} as any);

      vi.spyOn(pushNotificationService, "sendPushNotification")
        .mockResolvedValueOnce([{ token: "ExponentPushToken[bad]", status: "error", message: "DeviceNotRegistered" }])
        .mockResolvedValueOnce([{ token: "ExponentPushToken[good]", status: "ok" }]);

      const summary = await runPushReminderService();

      expect(summary).toEqual({
        totalUsersChecked: 2,
        notificationsSent: 1,
        notificationsFailed: 1,
        inactivityWarningsCount: 0,
        heartbeatRemindersCount: 1,
      });

      expect(userUpdateSpy).toHaveBeenCalledTimes(1);
      expect(userUpdateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 2 },
        }),
      );
      expect(jobCreateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            successCount: 1,
            failureCount: 1,
            status: "COMPLETED",
          }),
        }),
      );
    });
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import prisma from "../../src/config/prisma";
import * as emailService from "../../src/integrations/emailService";
import {
  evaluateUserReminder,
  runPushReminderService,
} from "../../src/services/pushReminderService";

describe("pushReminderService (email-only)", () => {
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
      expect(grace?.tier).toBe("FINAL_GRACE");

      const urgent = evaluateUserReminder({
        daysPassed: 25,
        minDaysRemaining: 5,
        pendingMessageCount: 1,
        hoursSinceLastReminder: Infinity,
      });
      expect(urgent?.kind).toBe("INACTIVITY_WARNING");
      expect(urgent?.tier).toBe("URGENT_7D");

      const advance = evaluateUserReminder({
        daysPassed: 18,
        minDaysRemaining: 12,
        pendingMessageCount: 1,
        hoursSinceLastReminder: Infinity,
      });
      expect(advance?.kind).toBe("INACTIVITY_WARNING");
      expect(advance?.tier).toBe("ADVANCE_14D");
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
    it("sends email reminders without requiring device tokens and only updates lastReminderSentAt on success", async () => {
      const sixDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);

      vi.spyOn(prisma.user, "findMany").mockResolvedValue([
        {
          id: 1,
          name: "Failed Email User",
          email: "fail@example.com",
          lastLoginAt: sixDaysAgo,
          lastReminderSentAt: null,
          defaultTriggerAfterDays: 30,
          messages: [],
        },
        {
          id: 2,
          name: "Healthy Email User",
          email: "good@example.com",
          lastLoginAt: sixDaysAgo,
          lastReminderSentAt: null,
          defaultTriggerAfterDays: 30,
          messages: [],
        },
      ] as any);

      const userUpdateSpy = vi.spyOn(prisma.user, "update").mockResolvedValue({} as any);
      const jobCreateSpy = vi.spyOn(prisma.jobExecution, "create").mockResolvedValue({} as any);

      const sendReminderSpy = vi
        .spyOn(emailService, "sendReminderEmail")
        .mockRejectedValueOnce(new Error("Email delivery failed"))
        .mockResolvedValueOnce({ messageId: "reminder-msg-1", previewUrl: false });

      const summary = await runPushReminderService();

      expect(sendReminderSpy).toHaveBeenCalledTimes(2);
      expect(sendReminderSpy).toHaveBeenNthCalledWith(
        2,
        "good@example.com",
        expect.objectContaining({
          subject: "Last Words Check-In Reminder",
          userName: "Healthy Email User",
          tier: "HEARTBEAT_REMINDER",
        }),
      );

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

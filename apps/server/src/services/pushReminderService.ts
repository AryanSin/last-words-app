import { MessageStatus, Prisma } from "@prisma/client";
import prisma from "../config/prisma";
import { sendReminderEmail } from "../integrations/emailService";
import { logger, messageJobLogger } from "../utils/loggers";
import { acquireLock, releaseLock } from "../utils/redisLock";

export interface PushReminderSummary {
  totalUsersChecked: number;
  notificationsSent: number;
  notificationsFailed: number;
  inactivityWarningsCount: number;
  heartbeatRemindersCount: number;
}

const MS_PER_HOUR = 1000 * 60 * 60;
const MS_PER_DAY = MS_PER_HOUR * 24;

export type ReminderTier =
  | "ADVANCE_14D"
  | "URGENT_7D"
  | "FINAL_GRACE"
  | "HEARTBEAT_REMINDER";

export interface ReminderDecision {
  kind: "INACTIVITY_WARNING" | "HEARTBEAT_REMINDER";
  tier: ReminderTier;
  subject: string;
  body: string;
}

export const evaluateUserReminder = (params: {
  daysPassed: number;
  minDaysRemaining: number;
  pendingMessageCount: number;
  hoursSinceLastReminder: number;
}): ReminderDecision | null => {
  const { daysPassed, minDaysRemaining, pendingMessageCount, hoursSinceLastReminder } = params;

  if (pendingMessageCount > 0 && minDaysRemaining <= 14 && minDaysRemaining >= 0) {
    // Allow at most one daily warning (11h in final 24h window, 23h otherwise) to avoid cron jitter skips
    const cooldownHours = minDaysRemaining <= 1 ? 11 : 23;
    if (hoursSinceLastReminder < cooldownHours) {
      return null;
    }

    if (minDaysRemaining <= 1) {
      const daysText = minDaysRemaining === 0 ? "today" : "in 1 day";
      return {
        kind: "INACTIVITY_WARNING",
        tier: "FINAL_GRACE",
        subject: "Final Warning: Vault Dispatch Imminent",
        body: `You have ${pendingMessageCount} message(s) scheduled to send ${daysText} if you do not log in or confirm your Life Pulse.`,
      };
    }

    if (minDaysRemaining <= 7) {
      return {
        kind: "INACTIVITY_WARNING",
        tier: "URGENT_7D",
        subject: "Inactivity Alert: Vault Message Pending",
        body: `You have ${pendingMessageCount} message(s) scheduled to be sent in ${minDaysRemaining} day(s) if you do not log in to Last Words.`,
      };
    }

    return {
      kind: "INACTIVITY_WARNING",
      tier: "ADVANCE_14D",
      subject: "Advance Reminder: Check-In Needed Soon",
      body: `You have ${pendingMessageCount} message(s) scheduled in ${minDaysRemaining} day(s). Log in to Last Words to refresh your inactivity timer.`,
    };
  }

  // Heartbeat check-in reminder every ~2 days once user has been inactive 5+ days
  if (daysPassed >= 5 && hoursSinceLastReminder >= 47) {
    return {
      kind: "HEARTBEAT_REMINDER",
      tier: "HEARTBEAT_REMINDER",
      subject: "Last Words Check-In Reminder",
      body: `It has been ${daysPassed} day(s) since your last check-in. Open Last Words and sign in to keep your inactivity timer reset.`,
    };
  }

  return null;
};

/**
 * Executes the email-only inactivity reminder engine.
 * Sends email warnings to users whose messages will be triggered within 14 days,
 * and periodic check-in reminder emails to users inactive for 5+ days.
 */
export const runPushReminderService = async (): Promise<PushReminderSummary> => {
  const summary: PushReminderSummary = {
    totalUsersChecked: 0,
    notificationsSent: 0,
    notificationsFailed: 0,
    inactivityWarningsCount: 0,
    heartbeatRemindersCount: 0,
  };

  const lockToken = await acquireLock("run-push-reminder", 120000);
  if (!lockToken) {
    messageJobLogger(
      "[PushReminderService] Another push reminder run is already active; skipping.",
    );
    return summary;
  }

  const startDate = new Date();
  let cronJobExecution: Prisma.JobExecutionCreateInput = {
    startedAt: startDate,
    jobName: "pushReminderService",
    status: "RUNNING",
  };

  try {
    const usersToCheck = await prisma.user.findMany({
      where: {
        archived: false,
        email: {
          not: null,
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        lastLoginAt: true,
        lastReminderSentAt: true,
        defaultTriggerAfterDays: true,
        messages: {
          where: {
            status: MessageStatus.PENDING,
          },
          select: {
            id: true,
            title: true,
            triggerAfterDays: true,
          },
        },
      },
    });

    summary.totalUsersChecked = usersToCheck.length;
    const now = Date.now();

    for (const user of usersToCheck) {
      const targetEmail = user.email?.trim();
      if (!targetEmail) continue;

      const lastLogin = new Date(user.lastLoginAt).getTime();
      const daysPassed = Math.floor((now - lastLogin) / MS_PER_DAY);

      const lastReminderTime = user.lastReminderSentAt
        ? new Date(user.lastReminderSentAt).getTime()
        : 0;
      const hoursSinceLastReminder = lastReminderTime
        ? (now - lastReminderTime) / MS_PER_HOUR
        : Infinity;

      const pendingMessages = user.messages;
      let minDaysRemaining = Infinity;

      for (const msg of pendingMessages) {
        const threshold = msg.triggerAfterDays ?? user.defaultTriggerAfterDays ?? 365;
        const remaining = threshold - daysPassed;
        if (remaining < minDaysRemaining) {
          minDaysRemaining = remaining;
        }
      }

      const decision = evaluateUserReminder({
        daysPassed,
        minDaysRemaining,
        pendingMessageCount: pendingMessages.length,
        hoursSinceLastReminder,
      });

      if (!decision) continue;

      try {
        await sendReminderEmail(targetEmail, {
          subject: decision.subject,
          body: decision.body,
          userName: user.name,
          tier: decision.tier,
        });

        summary.notificationsSent++;
        if (decision.kind === "INACTIVITY_WARNING") {
          summary.inactivityWarningsCount++;
        } else {
          summary.heartbeatRemindersCount++;
        }

        await prisma.user.update({
          where: { id: user.id },
          data: { lastReminderSentAt: new Date() },
        });
      } catch (err) {
        summary.notificationsFailed++;
        logger.error(
          `[PushReminderService] Failed sending reminder email to user ${user.id}:`,
          err,
        );
      }
    }

    messageJobLogger(
      `[PushReminderService] Checked ${summary.totalUsersChecked} users. Dispatched ${summary.notificationsSent} reminder email(s), ${summary.notificationsFailed} failed (${summary.inactivityWarningsCount} imminent dispatch warnings, ${summary.heartbeatRemindersCount} heartbeat reminders).`,
    );

    cronJobExecution = {
      ...cronJobExecution,
      successCount: summary.notificationsSent,
      failureCount: summary.notificationsFailed,
      completedAt: new Date(),
      status: "COMPLETED",
    };
  } catch (err: any) {
    logger.error("Push reminder service failed:", err);
    cronJobExecution = {
      ...cronJobExecution,
      completedAt: new Date(),
      status: `FAILED: ${String(err?.message || err).slice(0, 200)}`,
    };
  } finally {
    await releaseLock("run-push-reminder", lockToken);
  }

  await prisma.jobExecution.create({
    data: cronJobExecution,
  });

  return summary;
};

export default runPushReminderService;

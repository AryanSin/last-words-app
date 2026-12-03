"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runPushReminderService = exports.evaluateUserReminder = void 0;
const client_1 = require("@prisma/client");
const prisma_1 = __importDefault(require("../config/prisma"));
const loggers_1 = require("../utils/loggers");
const pushNotificationService_1 = __importDefault(require("./pushNotificationService"));
const MS_PER_HOUR = 1000 * 60 * 60;
const MS_PER_DAY = MS_PER_HOUR * 24;
const evaluateUserReminder = (params) => {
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
                payload: {
                    title: "Final Warning: Vault Dispatch Imminent",
                    body: `You have ${pendingMessageCount} message(s) scheduled to send ${daysText} if you do not open the app. Tap now to reset your timer.`,
                    priority: "high",
                    data: {
                        type: "INACTIVITY_WARNING",
                        tier: "FINAL_GRACE",
                        daysRemaining: minDaysRemaining,
                        messageCount: pendingMessageCount,
                    },
                },
            };
        }
        if (minDaysRemaining <= 7) {
            return {
                kind: "INACTIVITY_WARNING",
                payload: {
                    title: "Inactivity Alert: Vault Message Pending",
                    body: `You have ${pendingMessageCount} message(s) scheduled to be sent in ${minDaysRemaining} day(s) if you do not open the app. Tap to confirm you are safe.`,
                    priority: "high",
                    data: {
                        type: "INACTIVITY_WARNING",
                        tier: "URGENT_7D",
                        daysRemaining: minDaysRemaining,
                        messageCount: pendingMessageCount,
                    },
                },
            };
        }
        return {
            kind: "INACTIVITY_WARNING",
            payload: {
                title: "Advance Reminder: Check-In Needed Soon",
                body: `You have ${pendingMessageCount} message(s) scheduled in ${minDaysRemaining} day(s). Open Last Words to refresh your inactivity timer.`,
                priority: "high",
                data: {
                    type: "INACTIVITY_WARNING",
                    tier: "ADVANCE_14D",
                    daysRemaining: minDaysRemaining,
                    messageCount: pendingMessageCount,
                },
            },
        };
    }
    // Heartbeat check-in reminder every ~2 days once user has been inactive 5+ days
    if (daysPassed >= 5 && hoursSinceLastReminder >= 47) {
        return {
            kind: "HEARTBEAT_REMINDER",
            payload: {
                title: "Last Words Check-In",
                body: "You haven't checked in recently. Open Last Words to keep your inactivity timer reset.",
                priority: "high",
                data: {
                    type: "HEARTBEAT_REMINDER",
                    daysInactive: daysPassed,
                },
            },
        };
    }
    return null;
};
exports.evaluateUserReminder = evaluateUserReminder;
/**
 * Executes the push notification reminder engine.
 * Sends warnings to users whose messages will be triggered within 14 days if they do not open the app,
 * and periodic check-in reminders to users inactive for 5+ days.
 */
const runPushReminderService = async () => {
    const startDate = new Date();
    let cronJobExecution = {
        startedAt: startDate,
        jobName: "pushReminderService",
        status: "RUNNING",
    };
    const summary = {
        totalUsersChecked: 0,
        notificationsSent: 0,
        notificationsFailed: 0,
        inactivityWarningsCount: 0,
        heartbeatRemindersCount: 0,
    };
    try {
        const usersWithDevices = await prisma_1.default.user.findMany({
            where: {
                archived: false,
                deviceTokens: {
                    some: {},
                },
            },
            select: {
                id: true,
                name: true,
                lastLoginAt: true,
                lastReminderSentAt: true,
                defaultTriggerAfterDays: true,
                deviceTokens: {
                    select: { token: true },
                },
                messages: {
                    where: {
                        status: client_1.MessageStatus.PENDING,
                    },
                    select: {
                        id: true,
                        title: true,
                        triggerAfterDays: true,
                    },
                },
            },
        });
        summary.totalUsersChecked = usersWithDevices.length;
        const now = Date.now();
        for (const user of usersWithDevices) {
            const tokens = user.deviceTokens.map((d) => d.token).filter(Boolean);
            if (tokens.length === 0)
                continue;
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
            const decision = (0, exports.evaluateUserReminder)({
                daysPassed,
                minDaysRemaining,
                pendingMessageCount: pendingMessages.length,
                hoursSinceLastReminder,
            });
            if (!decision)
                continue;
            const sendResults = await pushNotificationService_1.default.sendPushNotification(tokens, decision.payload);
            const deliveredCount = sendResults.filter((r) => r.status === "ok").length;
            const failedCount = sendResults.filter((r) => r.status === "error").length;
            summary.notificationsSent += deliveredCount;
            summary.notificationsFailed += failedCount;
            if (deliveredCount > 0) {
                if (decision.kind === "INACTIVITY_WARNING") {
                    summary.inactivityWarningsCount++;
                }
                else {
                    summary.heartbeatRemindersCount++;
                }
                await prisma_1.default.user.update({
                    where: { id: user.id },
                    data: { lastReminderSentAt: new Date() },
                });
            }
        }
        (0, loggers_1.messageJobLogger)(`[PushReminderService] Checked ${summary.totalUsersChecked} mobile users. Dispatched ${summary.notificationsSent} push notifications, ${summary.notificationsFailed} failed (${summary.inactivityWarningsCount} imminent dispatch warnings, ${summary.heartbeatRemindersCount} heartbeat reminders).`);
        cronJobExecution = {
            ...cronJobExecution,
            successCount: summary.notificationsSent,
            failureCount: summary.notificationsFailed,
            completedAt: new Date(),
            status: "COMPLETED",
        };
    }
    catch (err) {
        loggers_1.logger.error("Push reminder service failed:", err);
        cronJobExecution = {
            ...cronJobExecution,
            completedAt: new Date(),
            status: `FAILED: ${String(err?.message || err).slice(0, 200)}`,
        };
    }
    await prisma_1.default.jobExecution.create({
        data: cronJobExecution,
    });
    return summary;
};
exports.runPushReminderService = runPushReminderService;
exports.default = exports.runPushReminderService;

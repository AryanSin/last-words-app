"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runMessageTriggerService = exports.cancelUserQueuedDeliveryJobs = void 0;
const client_1 = require("@prisma/client");
const constants_1 = require("../config/constants");
const prisma_1 = __importDefault(require("../config/prisma"));
const messageTriggerHelpers_1 = require("../helpers/messageTriggerHelpers");
const messageDeliveryQueue_1 = require("../queues/messageDeliveryQueue");
const loggers_1 = require("../utils/loggers");
const redisLock_1 = require("../utils/redisLock");
const cancelUserQueuedDeliveryJobs = async (userId) => {
    const userMessages = await prisma_1.default.message.findMany({
        where: {
            userId,
            status: {
                not: client_1.MessageStatus.SENT,
            },
        },
        select: {
            id: true,
        },
    });
    let removedCount = 0;
    for (const msg of userMessages) {
        try {
            const job = await messageDeliveryQueue_1.messageDeliveryQueue.getJob(`msg-${msg.id}`);
            if (job) {
                const state = await job.getState();
                if (state === "waiting" || state === "delayed" || state === "prioritized") {
                    await job.remove();
                    removedCount++;
                }
            }
        }
        catch (err) {
            loggers_1.logger.warn(`[TriggerService] Failed to cancel queued job for message ${msg.id}:`, err);
        }
    }
    return removedCount;
};
exports.cancelUserQueuedDeliveryJobs = cancelUserQueuedDeliveryJobs;
const runMessageTriggerService = async () => {
    const lockToken = await (0, redisLock_1.acquireLock)("run-message-trigger", 120000);
    if (!lockToken) {
        (0, loggers_1.messageJobLogger)("[TriggerService] Another message trigger evaluation is already running; skipping duplicate execution.");
        return;
    }
    const startDate = new Date();
    let shouldRecordExecution = false;
    let cronJobExecution = {
        startedAt: startDate,
        jobName: "messageTriggerService",
        status: "RUNNING",
    };
    try {
        const messageList = await prisma_1.default.message.findMany({
            where: {
                status: {
                    not: client_1.MessageStatus.SENT,
                },
                failedAttempts: {
                    lt: constants_1.MAX_MAIL_RETRIES,
                },
                user: {
                    NOT: {
                        archived: true,
                    },
                },
            },
            select: {
                id: true,
                triggerAfterDays: true,
                user: {
                    select: {
                        id: true,
                        lastLoginAt: true,
                        defaultTriggerAfterDays: true,
                    },
                },
            },
        });
        const messagesToTrigger = messageList.filter((message) => (0, messageTriggerHelpers_1.shouldTriggerMessage)(message, message.user));
        (0, loggers_1.messageJobLogger)(`[TriggerService] Found ${messageList.length} pending candidate messages. Triggering ${messagesToTrigger.length} overdue messages.`);
        if (messagesToTrigger.length > 0) {
            // Remove any leftover terminal jobs (completed/failed) with the same deterministic jobId
            // so BullMQ does not silently skip re-enqueueing an eligible PENDING message.
            for (const msg of messagesToTrigger) {
                try {
                    const existingJob = await messageDeliveryQueue_1.messageDeliveryQueue.getJob(`msg-${msg.id}`);
                    if (existingJob) {
                        const state = await existingJob.getState();
                        if (state === "completed" || state === "failed") {
                            await existingJob.remove();
                        }
                    }
                }
                catch (cleanupErr) {
                    loggers_1.logger.warn(`[TriggerService] Failed checking existing queue job for message ${msg.id}:`, cleanupErr);
                }
            }
            const jobs = messagesToTrigger.map((msg) => ({
                name: `send-message-${msg.id}`,
                data: { messageId: msg.id },
                opts: {
                    // Deterministic jobId prevents duplicate active/waiting jobs for the same message
                    jobId: `msg-${msg.id}`,
                    attempts: 3,
                    backoff: {
                        type: "exponential",
                        delay: 5000,
                    },
                    removeOnComplete: true,
                    removeOnFail: true,
                },
            }));
            await messageDeliveryQueue_1.messageDeliveryQueue.addBulk(jobs);
            (0, loggers_1.messageJobLogger)(`[TriggerService] Successfully enqueued ${jobs.length} delivery jobs to BullMQ.`);
        }
        shouldRecordExecution = messagesToTrigger.length > 0;
        cronJobExecution = {
            ...cronJobExecution,
            successCount: messagesToTrigger.length,
            failureCount: 0,
            completedAt: new Date(),
            status: "COMPLETED",
        };
    }
    catch (err) {
        loggers_1.logger.error("Message trigger service failed:", err);
        shouldRecordExecution = true;
        cronJobExecution = {
            ...cronJobExecution,
            completedAt: new Date(),
            status: `FAILED: ${String(err?.message || err).slice(0, 200)}`,
        };
    }
    finally {
        await (0, redisLock_1.releaseLock)("run-message-trigger", lockToken);
    }
    if (shouldRecordExecution) {
        await prisma_1.default.jobExecution.create({
            data: cronJobExecution,
        });
    }
};
exports.runMessageTriggerService = runMessageTriggerService;

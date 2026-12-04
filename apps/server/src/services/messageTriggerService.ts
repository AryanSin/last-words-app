import { MessageStatus, Prisma } from "@prisma/client";
import { MAX_MAIL_RETRIES } from "../config/constants";
import prisma from "../config/prisma";
import { shouldTriggerMessage } from "../helpers/messageTriggerHelpers";
import { messageDeliveryQueue } from "../queues/messageDeliveryQueue";
import { logger, messageJobLogger } from "../utils/loggers";
import { acquireLock, releaseLock } from "../utils/redisLock";

export const cancelUserQueuedDeliveryJobs = async (
  userId: number,
): Promise<number> => {
  const userMessages = await prisma.message.findMany({
    where: {
      userId,
      status: {
        not: MessageStatus.SENT,
      },
    },
    select: {
      id: true,
    },
  });

  let removedCount = 0;
  for (const msg of userMessages) {
    try {
      const job = await messageDeliveryQueue.getJob(`msg-${msg.id}`);
      if (job) {
        const state = await job.getState();
        if (state === "waiting" || state === "delayed" || state === "prioritized") {
          await job.remove();
          removedCount++;
        }
      }
    } catch (err) {
      logger.warn(
        `[TriggerService] Failed to cancel queued job for message ${msg.id}:`,
        err,
      );
    }
  }

  return removedCount;
};

export const runMessageTriggerService = async () => {
  const lockToken = await acquireLock("run-message-trigger", 120000);
  if (!lockToken) {
    messageJobLogger(
      "[TriggerService] Another message trigger evaluation is already running; skipping duplicate execution.",
    );
    return;
  }

  const startDate = new Date();
  let cronJobExecution: Prisma.JobExecutionCreateInput = {
    startedAt: startDate,
    jobName: "messageTriggerService",
    status: "RUNNING",
  };

  try {
    const messageList = await prisma.message.findMany({
      where: {
        status: {
          not: MessageStatus.SENT,
        },
        failedAttempts: {
          lt: MAX_MAIL_RETRIES,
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

    const messagesToTrigger = messageList.filter((message) =>
      shouldTriggerMessage(message, message.user),
    );

    messageJobLogger(
      `[TriggerService] Found ${messageList.length} pending candidate messages. Triggering ${messagesToTrigger.length} overdue messages.`,
    );

    if (messagesToTrigger.length > 0) {
      const jobs = messagesToTrigger.map((msg) => ({
        name: `send-message-${msg.id}`,
        data: { messageId: msg.id },
        opts: {
          // Deterministic jobId prevents duplicate queued jobs for the same message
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

      await messageDeliveryQueue.addBulk(jobs);
      messageJobLogger(
        `[TriggerService] Successfully enqueued ${jobs.length} delivery jobs to BullMQ.`,
      );
    }

    cronJobExecution = {
      ...cronJobExecution,
      successCount: messagesToTrigger.length,
      failureCount: 0,
      completedAt: new Date(),
      status: "COMPLETED",
    };
  } catch (err: any) {
    logger.error("Message trigger service failed:", err);
    cronJobExecution = {
      ...cronJobExecution,
      completedAt: new Date(),
      status: `FAILED: ${String(err?.message || err).slice(0, 200)}`,
    };
  } finally {
    await releaseLock("run-message-trigger", lockToken);
  }

  await prisma.jobExecution.create({
    data: cronJobExecution,
  });
};

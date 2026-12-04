"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emailQueue = void 0;
const emailService_1 = require("../integrations/emailService");
const loggers_1 = require("../utils/loggers");
class EmailQueue {
    concurrency;
    running = 0;
    queue = [];
    jobStatusMap = new Map();
    maxHistory = 100;
    maxQueueLength = 500;
    constructor(concurrency = 5) {
        this.concurrency = concurrency;
    }
    /**
     * Enqueue a mail sending job to run asynchronously in the background.
     * Resolves immediately with the unique job ID.
     */
    enqueueMail(options) {
        if (this.queue.length >= this.maxQueueLength) {
            throw new Error("Email test queue capacity reached; try again shortly.");
        }
        const jobId = `mail-job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const ownerId = options.ownerId ?? "operator";
        const statusObj = {
            id: jobId,
            status: "queued",
            recipient: options.to,
            subject: options.subject,
            enqueuedAt: new Date().toISOString(),
        };
        if (this.jobStatusMap.size >= this.maxHistory) {
            const oldestKey = this.jobStatusMap.keys().next().value;
            if (oldestKey)
                this.jobStatusMap.delete(oldestKey);
        }
        this.jobStatusMap.set(jobId, { ownerId, dto: statusObj });
        loggers_1.logger.info(`[EmailQueue] Queued test email job ${jobId} for ${options.to}`);
        this.queue.push({
            job: async () => {
                statusObj.status = "processing";
                statusObj.startedAt = new Date().toISOString();
                loggers_1.logger.info(`[EmailQueue] Starting background delivery for job ${jobId} to ${options.to}`);
                try {
                    let res;
                    if (options.customOptions) {
                        res = await (0, emailService_1.sendCustomEmail)(options.customOptions);
                    }
                    else {
                        res = await (0, emailService_1.sendEmail)(options.to, options.subject, options.content, options.senderName, options.recipientName);
                    }
                    statusObj.status = "completed";
                    statusObj.messageId = res.messageId;
                    statusObj.previewUrl = res.previewUrl;
                    statusObj.completedAt = new Date().toISOString();
                    loggers_1.logger.info(`[EmailQueue] Job ${jobId} successfully delivered! Message ID: ${res.messageId}`);
                    return res;
                }
                catch (err) {
                    statusObj.status = "failed";
                    statusObj.error = err?.message || String(err);
                    statusObj.completedAt = new Date().toISOString();
                    loggers_1.logger.error(`[EmailQueue] Job ${jobId} failed to deliver:`, err);
                    throw err;
                }
            },
            resolve: () => { },
            reject: () => { },
        });
        this.processNext();
        return jobId;
    }
    getJobStatus(jobId, requesterOwner) {
        const entry = this.jobStatusMap.get(jobId);
        if (!entry)
            return undefined;
        if (requesterOwner !== "operator" && entry.ownerId !== requesterOwner) {
            return undefined;
        }
        return { ...entry.dto };
    }
    getRecentJobs(requesterOwner) {
        const all = Array.from(this.jobStatusMap.values()).reverse();
        const filtered = requesterOwner === "operator"
            ? all
            : all.filter((entry) => entry.ownerId === requesterOwner);
        return filtered.map((entry) => ({ ...entry.dto }));
    }
    /**
     * Synchronous job dispatch (waits for job completion before returning).
     */
    async add(job) {
        if (this.queue.length >= this.maxQueueLength) {
            throw new Error("Email test queue capacity reached; try again shortly.");
        }
        return new Promise((resolve, reject) => {
            this.queue.push({
                job,
                resolve,
                reject,
            });
            this.processNext();
        });
    }
    async processNext() {
        if (this.running >= this.concurrency)
            return;
        const item = this.queue.shift();
        if (!item)
            return;
        this.running++;
        try {
            const result = await item.job();
            item.resolve(result);
        }
        catch (err) {
            item.reject(err);
        }
        finally {
            this.running--;
            this.processNext();
        }
    }
}
exports.emailQueue = new EmailQueue(5);

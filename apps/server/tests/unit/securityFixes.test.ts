import dns from "dns";
import { DeliveryChannel, MessageStatus } from "@prisma/client";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app";
import prisma from "../../src/config/prisma";
import redis from "../../src/config/redis";
import * as emailService from "../../src/integrations/emailService";
import { assertSafeSmtpTarget } from "../../src/integrations/emailService";
import {
  DisabledWhatsAppService,
  TwilioWhatsAppService,
  whatsappService,
} from "../../src/integrations/whatsappService";
import { globalErrorHandler, prismaErrorHandler } from "../../src/middleware/errorMiddleware";
import { messageDeliveryQueue } from "../../src/queues/messageDeliveryQueue";
import authServices from "../../src/services/authServices";
import { otpService } from "../../src/services/otpService";
import { runMessageTriggerService } from "../../src/services/messageTriggerService";
import { checkRateLimit, resetInMemoryRateLimiter } from "../../src/services/rateLimiterService";
import {
  generateAccessToken,
  generateTokens,
  hashToken,
  rotateRefreshToken,
} from "../../src/utils/authUtility";
import { encryptMessage } from "../../src/utils/crypto";
import { processDeliveryJob } from "../../src/workers/messageDeliveryWorker";

describe("Security Hardening Regression Suite", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetInMemoryRateLimiter();
  });

  describe("SSRF & URL Path Injection Defenses", () => {
    it("blocks loopback, private, link-local metadata, CGNAT, and disallowed ports in assertSafeSmtpTarget", async () => {
      await expect(assertSafeSmtpTarget("127.0.0.1", 587)).rejects.toThrow();
      await expect(assertSafeSmtpTarget("169.254.169.254", 587)).rejects.toThrow();
      await expect(assertSafeSmtpTarget("10.0.0.1", 587)).rejects.toThrow();
      await expect(assertSafeSmtpTarget("192.168.1.5", 587)).rejects.toThrow();
      await expect(assertSafeSmtpTarget("100.64.0.1", 587)).rejects.toThrow();
      await expect(assertSafeSmtpTarget("8.8.8.8", 6379)).rejects.toThrow(/Unsupported SMTP port/);

      vi.spyOn(dns.promises, "lookup").mockResolvedValue([
        { address: "127.0.0.1", family: 4 },
      ] as any);
      await expect(assertSafeSmtpTarget("internal.local", 587)).rejects.toThrow();
    });

    it("allows public IPv4 SMTP targets on valid ports", async () => {
      vi.spyOn(dns.promises, "lookup").mockResolvedValue([
        { address: "142.250.185.109", family: 4 },
      ] as any);
      await expect(assertSafeSmtpTarget("smtp.gmail.com", 465)).resolves.toBe("142.250.185.109");
    });

    it("rejects path traversal and non-SID values in TwilioWhatsAppService", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      const twilio = new TwilioWhatsAppService(
        "AC1234/../../Calls?foo=bar",
        "token-secret",
        "whatsapp:+14155550100",
      );
      const res = await twilio.sendMessage("+14155552671", "hello");
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Invalid Twilio Account SID/);
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe("Authorization, IDOR, Sort Validation & Error Redaction", () => {
    const userA = {
      id: 1,
      name: "User A",
      email: "a@example.com",
      phoneNumber: "+14155550001",
    };

    it("blocks horizontal IDOR on /users/:id* endpoints with 403 and rejects invalid sort queries", async () => {
      vi.spyOn(redis, "get").mockResolvedValue(null);
      vi.spyOn(prisma.user, "findUnique").mockResolvedValue(userA as any);
      const tokenA = generateAccessToken({ id: 1, email: "a@example.com" }, "web");

      expect(
        (await request(app).get("/users/2/messages").set("Authorization", `Bearer ${tokenA}`)).status,
      ).toBe(403);
      expect(
        (await request(app).get("/users/2").set("Authorization", `Bearer ${tokenA}`)).status,
      ).toBe(403);
      expect(
        (await request(app).delete("/users/2").set("Authorization", `Bearer ${tokenA}`)).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .patch("/users/2/default-trigger")
            .set("Authorization", `Bearer ${tokenA}`)
            .send({ defaultTriggerAfterDays: 10 })
        ).status,
      ).toBe(403);

      // Admin-only routes reject normal authenticated users without X-Job-Secret
      expect(
        (await request(app).get("/users").set("Authorization", `Bearer ${tokenA}`)).status,
      ).toBe(401);
      expect(
        (await request(app).get("/metrics/messages").set("Authorization", `Bearer ${tokenA}`)).status,
      ).toBe(401);

      // Operator GET /users rejects disallowed sort fields like password and array ?sort[]=a
      const secret = process.env.JOB_SECRET || "dev_job_secret_change_me";
      const badSort = await request(app)
        .get("/users?sort=password,asc")
        .set("Authorization", `Bearer ${tokenA}`)
        .set("X-Job-Secret", secret);
      expect(badSort.status).toBe(400);

      const arraySort = await request(app)
        .get("/users?sort[]=createdAt")
        .set("Authorization", `Bearer ${tokenA}`)
        .set("X-Job-Secret", secret);
      expect(arraySort.status).toBe(400);
    });

    it("fails closed with 503 when Redis revocation check errors", async () => {
      vi.spyOn(redis, "get").mockRejectedValue(new Error("Redis connection down"));
      const token = generateAccessToken({ id: 1, email: "a@example.com" }, "web");

      const res = await request(app)
        .get("/users/me")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(503);
    });
  });

  describe("OAuth Linking, Pre-Hijack, Session Rotation & Rate Limiter Fallback", () => {
    it("refuses Google OAuth linking onto unverified existing account", async () => {
      vi.spyOn(prisma.user, "findUnique")
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 99,
          email: "victim@example.com",
          isEmailVerified: false,
          authProviders: ["LOCAL"],
        } as any);

      await expect(
        authServices.findOrCreateGoogleUser({
          googleId: "g-attacker",
          email: "victim@example.com",
          emailVerified: true,
        }),
      ).rejects.toThrow(/unverified account/i);
    });

    it("hashes refresh tokens in Redis and performs single-use atomic rotation preserving platform", async () => {
      const store = new Map<string, string>();
      vi.spyOn(redis, "set").mockImplementation((async (k: string, v: string) => {
        store.set(k, v);
        return "OK";
      }) as any);
      vi.spyOn(redis, "sadd").mockResolvedValue(1 as any);
      vi.spyOn(redis, "expire").mockResolvedValue(1 as any);
      vi.spyOn(redis, "srem").mockResolvedValue(1 as any);
      vi.spyOn(redis, "eval").mockImplementation((async (_lua: string, _n: number, key: string) => {
        const val = store.get(key) ?? null;
        if (val) store.delete(key);
        return val;
      }) as any);

      const issued = await generateTokens({ id: 7, email: "u@example.com" }, "web");
      // Raw refresh token must NEVER appear in Redis keys
      expect(store.has(`refresh_token:${issued.refreshToken}`)).toBe(false);
      expect(store.has(`refresh_token:${hashToken(issued.refreshToken)}`)).toBe(true);

      // Concurrent attempts with the same refreshToken: only first succeeds, preserving web expiry (7d)
      const [r1, r2] = await Promise.allSettled([
        rotateRefreshToken(issued.refreshToken, "mobile"),
        rotateRefreshToken(issued.refreshToken, "mobile"),
      ]);
      expect(r1.status).toBe("fulfilled");
      expect(r2.status).toBe("rejected");
      if (r1.status === "fulfilled") {
        expect(r1.value.expiresIn).toBe(7 * 24 * 60 * 60);
      }
    });

    it("stores HMAC-hashed OTPs in Redis rather than plaintext", async () => {
      const redisValues = new Map<string, string>();
      vi.spyOn(redis, "eval").mockResolvedValue(1 as any);
      vi.spyOn(redis, "set").mockImplementation((async (k: string, v: any) => {
        redisValues.set(k, String(v));
        return "OK";
      }) as any);

      const { otp } = await otpService.generateOtp("+14155550999");
      const storedOtp = redisValues.get("otp:code:+14155550999");
      expect(storedOtp).toBeDefined();
      expect(storedOtp).not.toBe(otp);
      expect(storedOtp).toMatch(/^[a-f0-9]{64}$/);
    });

    it("enforces in-memory rate limits instead of failing open when Redis fails", async () => {
      vi.spyOn(redis, "eval").mockRejectedValue(new Error("ECONNREFUSED"));
      const key = `fallback-test-${Date.now()}`;
      expect((await checkRateLimit(key, 2, 10000)).allowed).toBe(true);
      expect((await checkRateLimit(key, 2, 10000)).allowed).toBe(true);
      expect((await checkRateLimit(key, 2, 10000)).allowed).toBe(false);
    });
  });

  describe("Dead Man's Switch Trigger, Archived Users & Check-In TOCTOU", () => {
    it("excludes archived users in runMessageTriggerService and uses deterministic jobId", async () => {
      vi.spyOn(redis, "set").mockResolvedValue("OK" as any);
      vi.spyOn(redis, "eval").mockResolvedValue(1 as any);

      const findSpy = vi.spyOn(prisma.message, "findMany").mockResolvedValue([
        {
          id: 55,
          triggerAfterDays: 10,
          user: {
            id: 5,
            lastLoginAt: new Date(Date.now() - 20 * 86400_000),
            defaultTriggerAfterDays: 30,
          },
        },
      ] as any);
      const getJobSpy = vi.spyOn(messageDeliveryQueue, "getJob").mockResolvedValue(undefined);
      const addBulkSpy = vi.spyOn(messageDeliveryQueue, "addBulk").mockResolvedValue([] as any);
      const jobExecSpy = vi.spyOn(prisma.jobExecution, "create").mockResolvedValue({} as any);

      await runMessageTriggerService();

      expect(getJobSpy).toHaveBeenCalledWith("msg-55");

      expect(findSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            user: { NOT: { archived: true } },
          }),
        }),
      );
      expect(addBulkSpy).toHaveBeenCalledWith([
        expect.objectContaining({
          opts: expect.objectContaining({ jobId: "msg-55" }),
        }),
      ]);
      expect(jobExecSpy).toHaveBeenCalledTimes(1);
    });

    it("skips JobExecution creation in runMessageTriggerService when 0 overdue messages are found", async () => {
      vi.spyOn(redis, "set").mockResolvedValue("OK" as any);
      vi.spyOn(redis, "eval").mockResolvedValue(1 as any);

      vi.spyOn(prisma.message, "findMany").mockResolvedValue([
        {
          id: 56,
          triggerAfterDays: 30,
          user: {
            id: 6,
            lastLoginAt: new Date(Date.now() - 2 * 86400_000),
            defaultTriggerAfterDays: 30,
          },
        },
      ] as any);
      const addBulkSpy = vi.spyOn(messageDeliveryQueue, "addBulk").mockResolvedValue([] as any);
      const jobExecSpy = vi.spyOn(prisma.jobExecution, "create").mockResolvedValue({} as any);

      await runMessageTriggerService();

      expect(addBulkSpy).not.toHaveBeenCalled();
      expect(jobExecSpy).not.toHaveBeenCalled();
    });

    it("skips queued delivery in processDeliveryJob when user is archived or checked in (TOCTOU)", async () => {
      vi.spyOn(redis, "set").mockResolvedValue("OK" as any);
      vi.spyOn(redis, "eval").mockResolvedValue(1 as any);
      const sendSpy = vi.spyOn(emailService, "sendEmail");

      // Archived user
      vi.spyOn(prisma.message, "findUnique").mockResolvedValueOnce({
        id: 10,
        status: MessageStatus.PENDING,
        deliveryChannel: DeliveryChannel.EMAIL,
        triggerAfterDays: 10,
        content: encryptMessage("secret"),
        title: encryptMessage("title"),
        user: {
          id: 1,
          name: "Arch",
          email: "arch@example.com",
          phoneNumber: null,
          archived: true,
          lastLoginAt: new Date(Date.now() - 30 * 86400_000),
          defaultTriggerAfterDays: 10,
        },
        deliveryEvents: [],
      } as any);

      const archRes = await processDeliveryJob({ id: "job-1", data: { messageId: 10 } } as any);
      expect(archRes).toEqual({ skipped: true, reason: "User is archived" });

      // User checked in right after job was queued
      vi.spyOn(prisma.message, "findUnique").mockResolvedValueOnce({
        id: 11,
        status: MessageStatus.PENDING,
        deliveryChannel: DeliveryChannel.EMAIL,
        triggerAfterDays: 10,
        content: encryptMessage("secret"),
        title: encryptMessage("title"),
        user: {
          id: 2,
          name: "Alive",
          email: "alive@example.com",
          phoneNumber: null,
          archived: false,
          lastLoginAt: new Date(), // checked in just now!
          defaultTriggerAfterDays: 10,
        },
        deliveryEvents: [],
      } as any);

      const checkinRes = await processDeliveryJob({ id: "job-2", data: { messageId: 11 } } as any);
      expect(checkinRes).toEqual({
        skipped: true,
        reason: "User checked in; inactivity threshold no longer met",
      });
      expect(sendSpy).not.toHaveBeenCalled();
    });

    it("does not skip sendEmail for a PENDING EMAIL message even if a prior historical DeliveryEvent exists", async () => {
      vi.spyOn(redis, "set").mockResolvedValue("OK" as any);
      vi.spyOn(redis, "eval").mockResolvedValue(1 as any);
      const sendSpy = vi
        .spyOn(emailService, "sendEmail")
        .mockResolvedValue({ messageId: "fresh-msg-id", previewUrl: false });
      vi.spyOn(prisma.deliveryEvent, "createMany").mockResolvedValue({ count: 1 } as any);
      vi.spyOn(prisma.systemMetric, "upsert").mockResolvedValue({} as any);
      vi.spyOn(prisma.message, "update").mockResolvedValue({} as any);

      vi.spyOn(prisma.message, "findUnique").mockResolvedValueOnce({
        id: 12,
        status: MessageStatus.PENDING,
        deliveryChannel: DeliveryChannel.EMAIL,
        recipientEmail: "recipient@example.com",
        recipientName: "Dep",
        triggerAfterDays: 1,
        failedAttempts: 0,
        content: encryptMessage("secret"),
        title: encryptMessage("title"),
        user: {
          id: 3,
          name: "Owner",
          email: "owner@example.com",
          phoneNumber: null,
          archived: false,
          lastLoginAt: new Date(Date.now() - 2 * 86400_000),
          defaultTriggerAfterDays: 30,
        },
        deliveryEvents: [
          { channel: DeliveryChannel.EMAIL, recipient: "recipient@example.com" },
        ],
      } as any);

      const res = await processDeliveryJob({ id: "job-12", data: { messageId: 12 } } as any);
      expect(res).toEqual(expect.objectContaining({ success: true, messageId: 12 }));
      expect(sendSpy).toHaveBeenCalledWith(
        "recipient@example.com",
        "title",
        "secret",
        "Owner",
        "Dep",
      );
    });

    it("refuses Ethereal test fallback in initializeEmailService when NODE_ENV=production", async () => {
      const originalEnv = { ...process.env };
      process.env.NODE_ENV = "production";
      delete process.env.GMAIL_CLIENT_ID;
      delete process.env.GMAIL_CLIENT_SECRET;
      delete process.env.GMAIL_REFRESH_TOKEN;
      delete process.env.GOOGLE_WEB_CLIENT_ID;
      delete process.env.GOOGLE_CLIENT_ID;
      delete process.env.SMTP_HOST;
      delete process.env.SMTP_USER;
      delete process.env.SMTP_PASS;
      emailService.resetTransporter();

      try {
        await expect(emailService.initializeEmailService(true)).rejects.toThrow(
          /production.*Ethereal/i,
        );
      } finally {
        process.env = originalEnv;
        emailService.resetTransporter();
      }
    });

    it("fails closed in DisabledWhatsAppService and redacts internal errors in globalErrorHandler", async () => {
      const disabledWa = new DisabledWhatsAppService();
      const otpRes = await disabledWa.sendOtp();
      expect(otpRes.success).toBe(false);
      expect(otpRes.error).toMatch(/not configured/i);

      const statusMock = vi.fn().mockReturnThis();
      const jsonMock = vi.fn();
      globalErrorHandler(
        new Error("SELECT password FROM users WHERE internal_secret = 1"),
        {} as any,
        { status: statusMock, json: jsonMock } as any,
        vi.fn(),
      );
      expect(statusMock).toHaveBeenCalledWith(500);
      expect(jsonMock).toHaveBeenCalledWith({
        status: "error",
        message: "Internal server error",
      });

      const nextSpy = vi.fn();
      prismaErrorHandler(
        { name: "PrismaClientValidationError", message: "Invalid field password" },
        {} as any,
        {} as any,
        nextSpy,
      );
      expect(nextSpy).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400, message: "Invalid query or input parameter" }),
      );
    });
  });
});

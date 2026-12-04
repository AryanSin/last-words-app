import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app";
import { JOB_SECRET } from "../../src/config/env";
import prisma from "../../src/config/prisma";
import redis from "../../src/config/redis";
import { generateAccessToken } from "../../src/utils/authUtility";

describe("Message Service Test API (/messages/test & /jobs/* authorization + diagnostics)", () => {
  const mockUserA = {
    id: 101,
    name: "Alice Test",
    email: "alice@example.com",
    phoneNumber: "+14155550101",
    archived: false,
    isEmailVerified: true,
    isPhoneVerified: true,
    defaultTriggerAfterDays: 30,
    lastLoginAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockUserB = {
    id: 202,
    name: "Bob Test",
    email: "bob@example.com",
    phoneNumber: "+14155550202",
    archived: false,
    isEmailVerified: true,
    isPhoneVerified: true,
    defaultTriggerAfterDays: 30,
    lastLoginAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  let tokenA: string;
  let tokenB: string;

  beforeEach(() => {
    tokenA = generateAccessToken({ id: mockUserA.id, email: mockUserA.email }, "web");
    tokenB = generateAccessToken({ id: mockUserB.id, email: mockUserB.email }, "web");

    vi.spyOn(redis, "get").mockResolvedValue(null);
    vi.spyOn(prisma.user, "findUnique").mockImplementation((async (args: any) => {
      if (args?.where?.id === mockUserA.id) return mockUserA as any;
      if (args?.where?.id === mockUserB.id) return mockUserB as any;
      return null;
    }) as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects unauthenticated access to /messages/test*, /messages/test/queue*, and /jobs/*", async () => {
    expect((await request(app).post("/messages/test").send({ service: "dev" })).status).toBe(401);
    expect((await request(app).post("/messages/test-send").send({ service: "dev" })).status).toBe(401);
    expect((await request(app).get("/messages/test/queue")).status).toBe(401);
    expect((await request(app).get("/messages/test/queue/job-1")).status).toBe(401);
    expect((await request(app).post("/jobs/test-message").send({ service: "dev" })).status).toBe(401);
    expect((await request(app).post("/jobs/trigger-message").send({})).status).toBe(401);
    expect((await request(app).post("/jobs/trigger-reminders").send({})).status).toBe(401);
  });

  it("POST /messages/test with service='dev' succeeds for authenticated users", async () => {
    const res = await request(app)
      .post("/messages/test")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        service: "dev",
        recipientPhone: "+14155552671",
        title: "Dev WhatsApp Test",
        content: "Testing dev whatsapp delivery",
      });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("status", "success");
    expect(res.body.data).toHaveProperty("overallSuccess", true);
    expect(res.body.data.servicesTested).toContain("dev");
    expect(res.body.data.results.dev).toMatchObject({
      success: true,
      provider: "dev",
      recipient: "+14155552671",
    });
    expect(res.body.data.results.dev.messageId).toBeDefined();
    expect(typeof res.body.data.results.dev.durationMs).toBe("number");
  });

  it("POST /messages/test with service='twilio' without credentials reports diagnostic failure gracefully", async () => {
    const res = await request(app)
      .post("/messages/test")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        service: "twilio",
        recipientPhone: "+14155552671",
        content: "Testing twilio credentials check",
      });

    expect(res.status).toBe(200);
    expect(res.body.data.results.twilio).toBeDefined();
    expect(res.body.data.results.twilio.provider).toBe("twilio");
    expect(res.body.data.results.twilio.details.mode).toBe("whatsapp");
    expect(res.body.data.results.twilio.success).toBe(false);
    expect(res.body.data.results.twilio.error).toMatch(/credentials/i);
  });

  it("POST /messages/test with twilioMode='sms' targets SMS mode", async () => {
    const res = await request(app)
      .post("/messages/test")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        service: "twilio",
        twilioMode: "sms",
        recipientPhone: "+14155552671",
        content: "Testing twilio SMS dispatch mode",
      });

    expect(res.status).toBe(200);
    expect(res.body.data.results.twilio.details.mode).toBe("sms");
  });

  it("POST /messages/test with service='smtp' enqueues mail and scopes queue history to the owning user", async () => {
    const postRes = await request(app)
      .post("/messages/test")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        service: "smtp",
        recipientEmail: "queued-test@example.com",
        title: "SMTP Queue Verification",
        content: "Hello from test suite verifying email queue",
      });

    expect(postRes.status).toBe(200);
    const jobId = postRes.body.data.results.smtp.details.jobId;
    expect(jobId).toMatch(/^mail-job-/);

    // Owner User A sees their job
    const getOwnRes = await request(app)
      .get(`/messages/test/queue/${jobId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(getOwnRes.status).toBe(200);
    expect(getOwnRes.body.data.id).toBe(jobId);
    expect(getOwnRes.body.data.recipient).toBe("queued-test@example.com");

    // Different User B cannot read User A's queued job DTO
    const getOtherRes = await request(app)
      .get(`/messages/test/queue/${jobId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(getOtherRes.status).toBe(404);

    const listOwn = await request(app)
      .get("/messages/test/queue")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(listOwn.status).toBe(200);
    expect(listOwn.body.data.some((j: any) => j.id === jobId)).toBe(true);

    const listOther = await request(app)
      .get("/messages/test/queue")
      .set("Authorization", `Bearer ${tokenB}`);
    expect(listOther.status).toBe(200);
    expect(listOther.body.data.some((j: any) => j.id === jobId)).toBe(false);
  });

  it("POST /jobs/test-message and /jobs/test-send succeed with valid X-Job-Secret header", async () => {
    const secret = JOB_SECRET || "dev_job_secret_change_me";

    const res1 = await request(app)
      .post("/jobs/test-message")
      .set("X-Job-Secret", secret)
      .send({
        service: "dev",
        recipientPhone: "+14155552671",
      });
    expect(res1.status).toBe(200);
    expect(res1.body.data.overallSuccess).toBe(true);

    const res2 = await request(app)
      .post("/jobs/test-send")
      .set("X-Job-Secret", secret)
      .send({
        service: "dev",
        recipientPhone: "+14155552671",
      });
    expect(res2.status).toBe(200);
    expect(res2.body.data.overallSuccess).toBe(true);
  });

  it("POST /messages/test validates payload schema when authenticated", async () => {
    const badEmail = await request(app)
      .post("/messages/test")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ recipientEmail: "not-a-valid-email" });
    expect(badEmail.status).toBe(400);

    const badPhone = await request(app)
      .post("/messages/test")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ recipientPhone: "12345" });
    expect(badPhone.status).toBe(400);

    const badService = await request(app)
      .post("/messages/test")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ service: "unknown_service" });
    expect(badService.status).toBe(400);
  });

  it("POST /messages/test with JWT token extracts user email when omitted and never leaks server SMTP_USER", async () => {
    process.env.SMTP_USER = "internal-server-secret@gmail.com";
    const res = await request(app)
      .post("/messages/test")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        service: "dev",
      });

    expect(res.status).toBe(200);
    expect(res.body.data.results.dev.recipient).toBe(mockUserA.phoneNumber);
    expect(JSON.stringify(res.body)).not.toContain("internal-server-secret@gmail.com");
  });
});

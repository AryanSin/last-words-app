import dns from "dns";
import { OAuth2Client } from "google-auth-library";
import nodemailer from "nodemailer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  initializeEmailService,
  resetTransporter,
  resolveFromAddress,
  resolveIPv4Host,
  sendEmail,
  verifyEmailConnection,
} from "../../src/integrations/emailService";

describe("emailService", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetTransporter();
    delete process.env.GMAIL_CLIENT_ID;
    delete process.env.GMAIL_CLIENT_SECRET;
    delete process.env.GMAIL_REFRESH_TOKEN;
    delete process.env.GMAIL_USER;
    delete process.env.GOOGLE_WEB_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_SECURE;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.SMTP_FROM;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  describe("resolveIPv4Host", () => {
    it("resolves hostnames strictly with family: 4", async () => {
      const lookupSpy = vi
        .spyOn(dns.promises, "lookup")
        .mockResolvedValue({ address: "142.250.185.109", family: 4 } as any);

      const result = await resolveIPv4Host("smtp.gmail.com");

      expect(lookupSpy).toHaveBeenCalledWith("smtp.gmail.com", { family: 4 });
      expect(result).toBe("142.250.185.109");
    });

    it("returns IP literals directly without DNS lookup", async () => {
      const lookupSpy = vi.spyOn(dns.promises, "lookup");
      expect(await resolveIPv4Host("127.0.0.1")).toBe("127.0.0.1");
      expect(lookupSpy).not.toHaveBeenCalled();
    });
  });

  describe("IPv4 SMTP transport", () => {
    it("pins Nodemailer host to resolved IPv4 while preserving TLS servername", async () => {
      process.env.SMTP_HOST = "smtp.gmail.com";
      process.env.SMTP_PORT = "465";
      process.env.SMTP_USER = "sender@gmail.com";
      process.env.SMTP_PASS = "app-pass";

      vi.spyOn(dns.promises, "lookup").mockResolvedValue({
        address: "142.250.185.109",
        family: 4,
      } as any);

      const sendMailMock = vi.fn().mockResolvedValue({ messageId: "smtp-id-1" });
      const createTransportSpy = vi
        .spyOn(nodemailer, "createTransport")
        .mockReturnValue({ sendMail: sendMailMock, verify: vi.fn() } as any);

      await initializeEmailService(true);
      await sendEmail("rcpt@example.com", "Test Subject", "Hello", "Sender", "Recipient");

      expect(createTransportSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          host: "142.250.185.109",
          port: 465,
          secure: true,
          tls: { servername: "smtp.gmail.com" },
        }),
      );
      expect(sendMailMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("Gmail REST API HTTPS transport", () => {
    it("sends raw MIME message over HTTPS via Gmail REST API when OAuth credentials are set", async () => {
      process.env.GMAIL_CLIENT_ID = "client-id.apps.googleusercontent.com";
      process.env.GMAIL_CLIENT_SECRET = "client-secret";
      process.env.GMAIL_REFRESH_TOKEN = "refresh-token";
      process.env.SMTP_FROM = '"Last Words" <owner@gmail.com>';

      const tokenSpy = vi
        .spyOn(OAuth2Client.prototype, "getAccessToken")
        .mockResolvedValue({ token: "ya29.test-access-token" } as any);

      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify({ id: "gmail-msg-123" }), { status: 200 }),
      );

      await initializeEmailService(true);
      const res = await sendEmail("rcpt@example.com", "Test Title", "Hello world", "Aryan", "Alex");

      expect(tokenSpy).toHaveBeenCalled();
      expect(fetchSpy).toHaveBeenCalledWith(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: "Bearer ya29.test-access-token",
            "Content-Type": "application/json",
          }),
        }),
      );

      const body = JSON.parse((fetchSpy.mock.calls[0]?.[1] as RequestInit).body as string);
      const decodedMime = Buffer.from(body.raw, "base64url").toString("utf8");
      expect(decodedMime).toContain("To: rcpt@example.com");
      expect(decodedMime).toContain("Subject: Test Title");
      expect(decodedMime).toContain("Content-Type: text/plain");
      expect(decodedMime).toContain("Content-Type: text/html");
      expect(res.messageId).toBe("gmail-msg-123");

      expect(await verifyEmailConnection()).toEqual({ success: true });
    });

    it("overrides placeholder noreply@lastwords.app with GMAIL_USER or SMTP_USER", () => {
      process.env.SMTP_FROM = '"Last Words" <noreply@lastwords.app>';
      process.env.SMTP_USER = "owner@gmail.com";
      expect(resolveFromAddress()).toBe('"Last Words" <owner@gmail.com>');

      process.env.GMAIL_USER = "primary@gmail.com";
      expect(resolveFromAddress()).toBe('"Last Words" <primary@gmail.com>');

      process.env.SMTP_FROM = '"Custom Sender" <custom@example.com>';
      expect(resolveFromAddress()).toBe('"Custom Sender" <custom@example.com>');
    });

    it("surfaces Gmail API error messages cleanly", async () => {
      process.env.GMAIL_CLIENT_ID = "client-id";
      process.env.GMAIL_CLIENT_SECRET = "client-secret";
      process.env.GMAIL_REFRESH_TOKEN = "refresh-token";

      vi.spyOn(OAuth2Client.prototype, "getAccessToken").mockResolvedValue({
        token: "ya29.test-access-token",
      } as any);

      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify({ error: { message: "Insufficient Permission" } }), {
          status: 403,
        }),
      );

      await expect(sendEmail("rcpt@example.com", "Title", "Body")).rejects.toThrow(
        "Gmail API error (403): Insufficient Permission",
      );
    });

    it("surfaces detailed OAuth invalid_grant description in sendEmail and verifyEmailConnection", async () => {
      process.env.GMAIL_CLIENT_ID = "client-id";
      process.env.GMAIL_CLIENT_SECRET = "client-secret";
      process.env.GMAIL_REFRESH_TOKEN = "expired-refresh-token";

      const oauthError = Object.assign(new Error("invalid_grant"), {
        response: {
          data: {
            error: "invalid_grant",
            error_description: "Token has been expired or revoked.",
          },
        },
      });

      vi.spyOn(OAuth2Client.prototype, "getAccessToken").mockRejectedValue(oauthError);

      await expect(sendEmail("rcpt@example.com", "Title", "Body")).rejects.toThrow(
        /Gmail OAuth error \(invalid_grant\): Token has been expired or revoked\./,
      );

      const verification = await verifyEmailConnection();
      expect(verification.success).toBe(false);
      expect(verification.error).toContain(
        "Gmail OAuth error (invalid_grant): Token has been expired or revoked.",
      );
    });

    it("normalizes quoted/padded GMAIL_* env vars and refreshes OAuth client when token changes", async () => {
      process.env.GMAIL_CLIENT_ID = '  "client-id-1"  ';
      process.env.GMAIL_CLIENT_SECRET = " 'client-secret-1' ";
      process.env.GMAIL_REFRESH_TOKEN = ' "refresh-token-1" ';

      const setCredentialsSpy = vi.spyOn(OAuth2Client.prototype, "setCredentials");
      vi.spyOn(OAuth2Client.prototype, "getAccessToken").mockResolvedValue({
        token: "ya29.token-1",
      } as any);

      expect(await verifyEmailConnection()).toEqual({ success: true });
      expect(setCredentialsSpy).toHaveBeenCalledWith({ refresh_token: "refresh-token-1" });

      process.env.GMAIL_REFRESH_TOKEN = "refresh-token-2";
      expect(await verifyEmailConnection()).toEqual({ success: true });
      expect(setCredentialsSpy).toHaveBeenCalledWith({ refresh_token: "refresh-token-2" });
      expect(setCredentialsSpy).toHaveBeenCalledTimes(2);
    });

    it("falls back to live SMTP when Gmail OAuth fails and SMTP credentials are configured", async () => {
      process.env.GMAIL_CLIENT_ID = "client-id";
      process.env.GMAIL_CLIENT_SECRET = "client-secret";
      process.env.GMAIL_REFRESH_TOKEN = "expired-refresh-token";
      process.env.SMTP_HOST = "smtp.gmail.com";
      process.env.SMTP_PORT = "465";
      process.env.SMTP_USER = "sender@gmail.com";
      process.env.SMTP_PASS = "app-pass";

      vi.spyOn(OAuth2Client.prototype, "getAccessToken").mockRejectedValue(
        new Error("invalid_grant"),
      );
      vi.spyOn(dns.promises, "lookup").mockResolvedValue({
        address: "142.250.185.109",
        family: 4,
      } as any);
      const sendMailMock = vi.fn().mockResolvedValue({ messageId: "smtp-fallback-id" });
      vi.spyOn(nodemailer, "createTransport").mockReturnValue({
        sendMail: sendMailMock,
        verify: vi.fn(),
      } as any);

      const res = await sendEmail("rcpt@example.com", "Subject", "Body");
      expect(res.messageId).toBe("smtp-fallback-id");
      expect(sendMailMock).toHaveBeenCalledTimes(1);
    });
  });
});

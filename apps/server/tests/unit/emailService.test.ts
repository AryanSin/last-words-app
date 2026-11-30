import dns from "dns";
import nodemailer from "nodemailer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  initializeEmailService,
  resetTransporter,
  resolveIPv4Host,
  sendEmail,
} from "../../src/integrations/emailService";

describe("emailService", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetTransporter();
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
});

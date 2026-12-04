import { OAuth2Client } from "google-auth-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { googleAuthService } from "../../src/integrations/googleAuthService";
import AppError from "../../src/utils/AppError";

describe("googleAuthService", () => {
  const originalFetch = global.fetch;
  const originalClientId = process.env.GOOGLE_CLIENT_ID;

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalClientId === undefined) {
      delete process.env.GOOGLE_CLIENT_ID;
    } else {
      process.env.GOOGLE_CLIENT_ID = originalClientId;
    }
  });

  it("extracts user info from verified tokeninfo when audience and email_verified match", async () => {
    vi.spyOn(OAuth2Client.prototype, "verifyIdToken").mockRejectedValue(
      new Error("Wrong number of segments in token"),
    );

    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("oauth2.googleapis.com/tokeninfo")) {
        return {
          ok: true,
          json: async () => ({
            sub: "google-12345",
            email: "user@example.com",
            name: "Test User",
            picture: "https://example.com/avatar.png",
            email_verified: "true",
            aud: "test-client-id.apps.googleusercontent.com",
          }),
        };
      }
      return { ok: false };
    }) as any;

    const result = await googleAuthService.verifyIdToken("mock_valid_tokeninfo_token");
    expect(result).toEqual({
      googleId: "google-12345",
      email: "user@example.com",
      name: "Test User",
      picture: "https://example.com/avatar.png",
      emailVerified: true,
    });
  });

  it("rejects arbitrary tokens via removed un-audience-checked userinfo fallback", async () => {
    vi.spyOn(OAuth2Client.prototype, "verifyIdToken").mockRejectedValue(
      new Error("Invalid token"),
    );

    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("oauth2/v3/userinfo")) {
        return {
          ok: true,
          json: async () => ({
            sub: "attacker-1",
            email: "victim@example.com",
            email_verified: true,
          }),
        };
      }
      return { ok: false };
    }) as any;

    await expect(googleAuthService.verifyIdToken("third_party_access_token")).rejects.toThrow(
      AppError,
    );
  });

  it("rejects foreign-audience tokeninfo responses", async () => {
    vi.spyOn(OAuth2Client.prototype, "verifyIdToken").mockRejectedValue(
      new Error("Invalid token"),
    );

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        sub: "google-12345",
        email: "user@example.com",
        email_verified: "true",
        aud: "attacker-client-id.apps.googleusercontent.com",
      }),
    }) as any;

    await expect(googleAuthService.verifyIdToken("foreign_aud_token")).rejects.toThrow(AppError);
  });

  it("rejects Google assertions when email_verified is false", async () => {
    vi.spyOn(OAuth2Client.prototype, "verifyIdToken").mockResolvedValue({
      getPayload: () => ({
        sub: "google-12345",
        email: "victim@example.com",
        email_verified: false,
      }),
    } as any);

    await expect(googleAuthService.verifyIdToken("unverified_email_id_token")).rejects.toThrow(
      /verified/i,
    );
  });

  it("fails closed when no Google client IDs are configured", async () => {
    const prevEnv = {
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
      GOOGLE_IOS_CLIENT_ID: process.env.GOOGLE_IOS_CLIENT_ID,
      GOOGLE_ANDROID_CLIENT_ID: process.env.GOOGLE_ANDROID_CLIENT_ID,
      GOOGLE_WEB_CLIENT_ID: process.env.GOOGLE_WEB_CLIENT_ID,
    };
    process.env.GOOGLE_CLIENT_ID = "";
    process.env.GOOGLE_IOS_CLIENT_ID = "";
    process.env.GOOGLE_ANDROID_CLIENT_ID = "";
    process.env.GOOGLE_WEB_CLIENT_ID = "";

    try {
      await expect(googleAuthService.verifyIdToken("any_token")).rejects.toThrow(/configured/i);
    } finally {
      Object.assign(process.env, prevEnv);
    }
  });
});

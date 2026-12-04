import { OAuth2Client } from "google-auth-library";
import {
  GOOGLE_ANDROID_CLIENT_ID,
  GOOGLE_CLIENT_ID,
  GOOGLE_IOS_CLIENT_ID,
  GOOGLE_WEB_CLIENT_ID,
} from "../config/env";
import AppError from "../utils/AppError";
import { logger } from "../utils/loggers";

export const getValidGoogleAudiences = (): string[] => {
  const rawIds = [
    process.env.GOOGLE_CLIENT_ID ?? GOOGLE_CLIENT_ID,
    process.env.GOOGLE_IOS_CLIENT_ID ?? GOOGLE_IOS_CLIENT_ID,
    process.env.GOOGLE_ANDROID_CLIENT_ID ?? GOOGLE_ANDROID_CLIENT_ID,
    process.env.GOOGLE_WEB_CLIENT_ID ?? GOOGLE_WEB_CLIENT_ID,
  ];
  return rawIds
    .flatMap((entry) => entry.split(","))
    .map((s) => s.trim())
    .filter(Boolean);
};

export interface GoogleUserInfo {
  googleId: string;
  email: string;
  name?: string;
  picture?: string;
  emailVerified: boolean;
}

export const googleAuthService = {
  async verifyIdToken(idToken: string): Promise<GoogleUserInfo> {
    const validAudiences = getValidGoogleAudiences();
    if (validAudiences.length === 0) {
      throw new AppError("Google OAuth client audiences are not configured", 500);
    }

    const client = new OAuth2Client(validAudiences[0]);

    try {
      const ticket = await client.verifyIdToken({
        idToken,
        audience: validAudiences.length === 1 ? validAudiences[0] : validAudiences,
      });

      const payload = ticket.getPayload();

      if (payload && payload.sub && payload.email) {
        if (payload.email_verified !== true) {
          throw new AppError("Google account email must be verified", 401);
        }

        return {
          googleId: payload.sub,
          email: payload.email,
          name: payload.name || payload.given_name,
          picture: payload.picture,
          emailVerified: true,
        };
      }
    } catch (err: any) {
      if (err instanceof AppError) {
        throw err;
      }
      logger.warn("Google OAuth client.verifyIdToken failed:", err?.message || err);
    }

    // Verified tokeninfo fallback only if audience matches validAudiences and email_verified is true
    try {
      const tokeninfoRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      );
      if (tokeninfoRes.ok) {
        const info = (await tokeninfoRes.json()) as any;
        const audMatches =
          typeof info.aud === "string" && validAudiences.includes(info.aud);
        const azpMatches =
          typeof info.azp === "string" && validAudiences.includes(info.azp);
        const isEmailVerified =
          info.email_verified === "true" || info.email_verified === true;

        if (info.sub && info.email && (audMatches || azpMatches)) {
          if (!isEmailVerified) {
            throw new AppError("Google account email must be verified", 401);
          }

          return {
            googleId: info.sub,
            email: info.email,
            name: info.name || info.given_name,
            picture: info.picture,
            emailVerified: true,
          };
        }
      }
    } catch (err: any) {
      if (err instanceof AppError) {
        throw err;
      }
    }

    throw new AppError("Invalid or expired Google ID token", 401);
  },
};

export default googleAuthService;

import dotenv from "dotenv";
dotenv.config();

const isProduction = process.env.NODE_ENV === "production";

const DEFAULT_JWT_SECRET = "jwt_secret_change_for_last_words_1234321";
const DEFAULT_ENCRYPTION_SECRET = "message_encryption_secret_for_last_words_1234321";

function requireProductionSecret(name: string, val: string | undefined, disallowed: string[]): string {
  const trimmed = val?.trim() || "";
  if (isProduction) {
    if (!trimmed || disallowed.includes(trimmed) || trimmed.startsWith("CHANGE_ME")) {
      throw new Error(`[Security] Missing or placeholder ${name} in production environment.`);
    }
    if (trimmed.length < 32) {
      throw new Error(`[Security] ${name} must be at least 32 characters in production.`);
    }
  }
  return trimmed;
}

const JWT_SECRET =
  requireProductionSecret("JWT_SECRET", process.env.JWT_SECRET, [DEFAULT_JWT_SECRET]) ||
  DEFAULT_JWT_SECRET;

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const REDIS_HOST = process.env.REDIS_HOST || "localhost";
const REDIS_PORT = process.env.REDIS_PORT ? parseInt(process.env.REDIS_PORT, 10) : 6379;
const REDIS_PASSWORD = process.env.REDIS_PASSWORD || "";
const REDIS_URL = process.env.REDIS_URL || "";

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
const GOOGLE_IOS_CLIENT_ID = process.env.GOOGLE_IOS_CLIENT_ID || "";
const GOOGLE_ANDROID_CLIENT_ID = process.env.GOOGLE_ANDROID_CLIENT_ID || "";
const GOOGLE_WEB_CLIENT_ID = process.env.GOOGLE_WEB_CLIENT_ID || "";
const WHATSAPP_PROVIDER = (
  process.env.WHATSAPP_PROVIDER || (isProduction ? "" : "dev")
).toLowerCase();

// Twilio Config
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID || "";
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || "";
const TWILIO_WHATSAPP_NUMBER = process.env.TWILIO_WHATSAPP_NUMBER || "";

// Meta WhatsApp Cloud API Config
const META_WHATSAPP_TOKEN = process.env.META_WHATSAPP_TOKEN || "";
const META_PHONE_NUMBER_ID = process.env.META_PHONE_NUMBER_ID || "";

// Message Content Encryption Secret
const MESSAGE_ENCRYPTION_SECRET =
  requireProductionSecret("MESSAGE_ENCRYPTION_SECRET", process.env.MESSAGE_ENCRYPTION_SECRET, [
    DEFAULT_ENCRYPTION_SECRET,
  ]) || DEFAULT_ENCRYPTION_SECRET;

// Operational / Job endpoint secret and HMAC key for OTPs
const JOB_SECRET = process.env.JOB_SECRET || (isProduction ? "" : "dev_job_secret_change_me");
const OTP_HMAC_SECRET = process.env.OTP_HMAC_SECRET || JWT_SECRET;
const CORS_ORIGIN = process.env.CORS_ORIGIN || "";

export {
  CORS_ORIGIN,
  GOOGLE_ANDROID_CLIENT_ID,
  GOOGLE_CLIENT_ID,
  GOOGLE_IOS_CLIENT_ID,
  GOOGLE_WEB_CLIENT_ID,
  JOB_SECRET,
  JWT_SECRET,
  MESSAGE_ENCRYPTION_SECRET,
  META_PHONE_NUMBER_ID,
  META_WHATSAPP_TOKEN,
  OTP_HMAC_SECRET,
  PORT,
  REDIS_HOST,
  REDIS_PASSWORD,
  REDIS_PORT,
  REDIS_URL,
  TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN,
  TWILIO_WHATSAPP_NUMBER,
  WHATSAPP_PROVIDER,
};

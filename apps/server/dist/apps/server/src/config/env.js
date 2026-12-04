"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WHATSAPP_PROVIDER = exports.TWILIO_WHATSAPP_NUMBER = exports.TWILIO_AUTH_TOKEN = exports.TWILIO_ACCOUNT_SID = exports.REDIS_URL = exports.REDIS_PORT = exports.REDIS_PASSWORD = exports.REDIS_HOST = exports.PORT = exports.OTP_HMAC_SECRET = exports.META_WHATSAPP_TOKEN = exports.META_PHONE_NUMBER_ID = exports.MESSAGE_ENCRYPTION_SECRET = exports.JWT_SECRET = exports.JOB_SECRET = exports.GOOGLE_WEB_CLIENT_ID = exports.GOOGLE_IOS_CLIENT_ID = exports.GOOGLE_CLIENT_ID = exports.GOOGLE_ANDROID_CLIENT_ID = exports.CORS_ORIGIN = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const isProduction = process.env.NODE_ENV === "production";
const DEFAULT_JWT_SECRET = "jwt_secret_change_for_last_words_1234321";
const DEFAULT_ENCRYPTION_SECRET = "message_encryption_secret_for_last_words_1234321";
function requireProductionSecret(name, val, disallowed) {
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
const JWT_SECRET = requireProductionSecret("JWT_SECRET", process.env.JWT_SECRET, [DEFAULT_JWT_SECRET]) ||
    DEFAULT_JWT_SECRET;
exports.JWT_SECRET = JWT_SECRET;
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
exports.PORT = PORT;
const REDIS_HOST = process.env.REDIS_HOST || "localhost";
exports.REDIS_HOST = REDIS_HOST;
const REDIS_PORT = process.env.REDIS_PORT ? parseInt(process.env.REDIS_PORT, 10) : 6379;
exports.REDIS_PORT = REDIS_PORT;
const REDIS_PASSWORD = process.env.REDIS_PASSWORD || "";
exports.REDIS_PASSWORD = REDIS_PASSWORD;
const REDIS_URL = process.env.REDIS_URL || "";
exports.REDIS_URL = REDIS_URL;
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
exports.GOOGLE_CLIENT_ID = GOOGLE_CLIENT_ID;
const GOOGLE_IOS_CLIENT_ID = process.env.GOOGLE_IOS_CLIENT_ID || "";
exports.GOOGLE_IOS_CLIENT_ID = GOOGLE_IOS_CLIENT_ID;
const GOOGLE_ANDROID_CLIENT_ID = process.env.GOOGLE_ANDROID_CLIENT_ID || "";
exports.GOOGLE_ANDROID_CLIENT_ID = GOOGLE_ANDROID_CLIENT_ID;
const GOOGLE_WEB_CLIENT_ID = process.env.GOOGLE_WEB_CLIENT_ID || "";
exports.GOOGLE_WEB_CLIENT_ID = GOOGLE_WEB_CLIENT_ID;
const WHATSAPP_PROVIDER = (process.env.WHATSAPP_PROVIDER || (isProduction ? "" : "dev")).toLowerCase();
exports.WHATSAPP_PROVIDER = WHATSAPP_PROVIDER;
// Twilio Config
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID || "";
exports.TWILIO_ACCOUNT_SID = TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || "";
exports.TWILIO_AUTH_TOKEN = TWILIO_AUTH_TOKEN;
const TWILIO_WHATSAPP_NUMBER = process.env.TWILIO_WHATSAPP_NUMBER || "";
exports.TWILIO_WHATSAPP_NUMBER = TWILIO_WHATSAPP_NUMBER;
// Meta WhatsApp Cloud API Config
const META_WHATSAPP_TOKEN = process.env.META_WHATSAPP_TOKEN || "";
exports.META_WHATSAPP_TOKEN = META_WHATSAPP_TOKEN;
const META_PHONE_NUMBER_ID = process.env.META_PHONE_NUMBER_ID || "";
exports.META_PHONE_NUMBER_ID = META_PHONE_NUMBER_ID;
// Message Content Encryption Secret
const MESSAGE_ENCRYPTION_SECRET = requireProductionSecret("MESSAGE_ENCRYPTION_SECRET", process.env.MESSAGE_ENCRYPTION_SECRET, [
    DEFAULT_ENCRYPTION_SECRET,
]) || DEFAULT_ENCRYPTION_SECRET;
exports.MESSAGE_ENCRYPTION_SECRET = MESSAGE_ENCRYPTION_SECRET;
// Operational / Job endpoint secret and HMAC key for OTPs
const JOB_SECRET = process.env.JOB_SECRET || (isProduction ? "" : "dev_job_secret_change_me");
exports.JOB_SECRET = JOB_SECRET;
const OTP_HMAC_SECRET = process.env.OTP_HMAC_SECRET || JWT_SECRET;
exports.OTP_HMAC_SECRET = OTP_HMAC_SECRET;
const CORS_ORIGIN = process.env.CORS_ORIGIN || "";
exports.CORS_ORIGIN = CORS_ORIGIN;

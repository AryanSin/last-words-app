"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.otpService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const env_1 = require("../config/env");
const redis_1 = __importDefault(require("../config/redis"));
const AppError_1 = __importDefault(require("../utils/AppError"));
const loggers_1 = require("../utils/loggers");
const OTP_EXPIRY_SECONDS = 300; // 5 minutes
const MAX_VERIFY_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_SECONDS = 600; // 10 minutes
const MAX_OTP_SENDS_IN_WINDOW = 3;
const ATOMIC_INCR_WITH_EXPIRE_LUA = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return count
`;
const ATOMIC_CONSUME_IF_EQUAL_LUA = `
local stored = redis.call('GET', KEYS[1])
if not stored or stored ~= ARGV[1] then
  return 0
end
redis.call('DEL', KEYS[1])
redis.call('DEL', KEYS[2])
return 1
`;
const hashOtp = (phoneNumber, otp) => crypto_1.default
    .createHmac("sha256", env_1.OTP_HMAC_SECRET)
    .update(`${phoneNumber}:${otp.trim()}`, "utf8")
    .digest("hex");
exports.otpService = {
    async generateOtp(phoneNumber) {
        const rateLimitKey = `otp:ratelimit:${phoneNumber}`;
        const sendCount = Number(await redis_1.default.eval(ATOMIC_INCR_WITH_EXPIRE_LUA, 1, rateLimitKey, RATE_LIMIT_WINDOW_SECONDS.toString()));
        if (sendCount > MAX_OTP_SENDS_IN_WINDOW) {
            const ttl = await redis_1.default.ttl(rateLimitKey);
            throw new AppError_1.default(`Too many OTP requests. Please try again in ${Math.max(1, Math.ceil(ttl / 60))} minute(s).`, 429);
        }
        const otp = crypto_1.default.randomInt(100000, 1000000).toString();
        const otpDigest = hashOtp(phoneNumber, otp);
        const codeKey = `otp:code:${phoneNumber}`;
        const attemptsKey = `otp:attempts:${phoneNumber}`;
        await redis_1.default.set(codeKey, otpDigest, "EX", OTP_EXPIRY_SECONDS);
        await redis_1.default.set(attemptsKey, 0, "EX", OTP_EXPIRY_SECONDS);
        loggers_1.logger.info(`Generated OTP for ${phoneNumber}`);
        return {
            otp,
            expiresInSeconds: OTP_EXPIRY_SECONDS,
        };
    },
    async verifyOtp(phoneNumber, inputOtp) {
        const codeKey = `otp:code:${phoneNumber}`;
        const attemptsKey = `otp:attempts:${phoneNumber}`;
        const storedDigest = await redis_1.default.get(codeKey);
        if (!storedDigest) {
            throw new AppError_1.default("OTP has expired or was not requested. Please request a new one.", 400);
        }
        const currentAttempts = Number(await redis_1.default.eval(ATOMIC_INCR_WITH_EXPIRE_LUA, 1, attemptsKey, OTP_EXPIRY_SECONDS.toString()));
        if (currentAttempts > MAX_VERIFY_ATTEMPTS) {
            await redis_1.default.del(codeKey);
            await redis_1.default.del(attemptsKey);
            throw new AppError_1.default("Too many incorrect attempts. This OTP has been invalidated.", 429);
        }
        const expectedDigest = hashOtp(phoneNumber, inputOtp);
        const storedBuf = Buffer.from(storedDigest, "utf8");
        const expectedBuf = Buffer.from(expectedDigest, "utf8");
        const matches = storedBuf.length === expectedBuf.length &&
            crypto_1.default.timingSafeEqual(storedBuf, expectedBuf);
        if (!matches) {
            const remaining = MAX_VERIFY_ATTEMPTS - currentAttempts;
            throw new AppError_1.default(`Invalid OTP. You have ${remaining} attempt(s) remaining.`, 400);
        }
        // Atomically consume the OTP so concurrent verifications cannot redeem the same code twice
        const consumed = Number(await redis_1.default.eval(ATOMIC_CONSUME_IF_EQUAL_LUA, 2, codeKey, attemptsKey, storedDigest));
        if (consumed !== 1) {
            throw new AppError_1.default("OTP has expired or was already used.", 400);
        }
        return true;
    },
};
exports.default = exports.otpService;

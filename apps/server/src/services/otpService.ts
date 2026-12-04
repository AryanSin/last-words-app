import crypto from "crypto";
import { OTP_HMAC_SECRET } from "../config/env";
import redis from "../config/redis";
import AppError from "../utils/AppError";
import { logger } from "../utils/loggers";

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

const hashOtp = (phoneNumber: string, otp: string): string =>
  crypto
    .createHmac("sha256", OTP_HMAC_SECRET)
    .update(`${phoneNumber}:${otp.trim()}`, "utf8")
    .digest("hex");

export const otpService = {
  async generateOtp(phoneNumber: string): Promise<{ otp: string; expiresInSeconds: number }> {
    const rateLimitKey = `otp:ratelimit:${phoneNumber}`;
    const sendCount = Number(
      await redis.eval(
        ATOMIC_INCR_WITH_EXPIRE_LUA,
        1,
        rateLimitKey,
        RATE_LIMIT_WINDOW_SECONDS.toString(),
      ),
    );

    if (sendCount > MAX_OTP_SENDS_IN_WINDOW) {
      const ttl = await redis.ttl(rateLimitKey);
      throw new AppError(
        `Too many OTP requests. Please try again in ${Math.max(1, Math.ceil(ttl / 60))} minute(s).`,
        429,
      );
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpDigest = hashOtp(phoneNumber, otp);

    const codeKey = `otp:code:${phoneNumber}`;
    const attemptsKey = `otp:attempts:${phoneNumber}`;

    await redis.set(codeKey, otpDigest, "EX", OTP_EXPIRY_SECONDS);
    await redis.set(attemptsKey, 0, "EX", OTP_EXPIRY_SECONDS);

    logger.info(`Generated OTP for ${phoneNumber}`);

    return {
      otp,
      expiresInSeconds: OTP_EXPIRY_SECONDS,
    };
  },

  async verifyOtp(phoneNumber: string, inputOtp: string): Promise<boolean> {
    const codeKey = `otp:code:${phoneNumber}`;
    const attemptsKey = `otp:attempts:${phoneNumber}`;

    const storedDigest = await redis.get(codeKey);

    if (!storedDigest) {
      throw new AppError("OTP has expired or was not requested. Please request a new one.", 400);
    }

    const currentAttempts = Number(
      await redis.eval(
        ATOMIC_INCR_WITH_EXPIRE_LUA,
        1,
        attemptsKey,
        OTP_EXPIRY_SECONDS.toString(),
      ),
    );

    if (currentAttempts > MAX_VERIFY_ATTEMPTS) {
      await redis.del(codeKey);
      await redis.del(attemptsKey);
      throw new AppError("Too many incorrect attempts. This OTP has been invalidated.", 429);
    }

    const expectedDigest = hashOtp(phoneNumber, inputOtp);
    const storedBuf = Buffer.from(storedDigest, "utf8");
    const expectedBuf = Buffer.from(expectedDigest, "utf8");

    const matches =
      storedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(storedBuf, expectedBuf);

    if (!matches) {
      const remaining = MAX_VERIFY_ATTEMPTS - currentAttempts;
      throw new AppError(`Invalid OTP. You have ${remaining} attempt(s) remaining.`, 400);
    }

    // Atomically consume the OTP so concurrent verifications cannot redeem the same code twice
    const consumed = Number(
      await redis.eval(ATOMIC_CONSUME_IF_EQUAL_LUA, 2, codeKey, attemptsKey, storedDigest),
    );
    if (consumed !== 1) {
      throw new AppError("OTP has expired or was already used.", 400);
    }

    return true;
  },
};

export default otpService;

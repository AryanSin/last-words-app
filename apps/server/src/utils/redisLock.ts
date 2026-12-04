import crypto from "crypto";
import redis from "../config/redis";
import { logger } from "./loggers";

const RELEASE_LOCK_LUA = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

const inMemoryTestLocks = new Map<string, { token: string; expiresAt: number }>();

export const acquireLock = async (
  key: string,
  ttlMs: number = 60000,
): Promise<string | null> => {
  const token = crypto.randomBytes(16).toString("hex");
  const fullKey = `lock:${key}`;

  try {
    const res = await redis.set(fullKey, token, "PX", ttlMs, "NX");
    return res === "OK" ? token : null;
  } catch (err) {
    if (process.env.NODE_ENV === "test") {
      const now = Date.now();
      const existing = inMemoryTestLocks.get(fullKey);
      if (existing && existing.expiresAt > now) {
        return null;
      }
      inMemoryTestLocks.set(fullKey, { token, expiresAt: now + ttlMs });
      return token;
    }
    logger.error(`[RedisLock] Failed to acquire lock ${fullKey}:`, err);
    return null;
  }
};

export const releaseLock = async (
  key: string,
  token: string,
): Promise<void> => {
  const fullKey = `lock:${key}`;
  try {
    await redis.eval(RELEASE_LOCK_LUA, 1, fullKey, token);
  } catch (err) {
    if (process.env.NODE_ENV === "test") {
      const existing = inMemoryTestLocks.get(fullKey);
      if (existing?.token === token) {
        inMemoryTestLocks.delete(fullKey);
      }
      return;
    }
    logger.warn(`[RedisLock] Failed to release lock ${fullKey}:`, err);
  }
};

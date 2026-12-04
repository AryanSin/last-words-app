import { User } from "@prisma/client";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../config/env";
import redis from "../config/redis";
import AppError from "./AppError";

// Token expiration policies:
// Web: 7 days access token, 30 days refresh token
// Mobile: 30 days access token, 180 days sliding refresh token (extended whenever refreshed)
export const WEB_ACCESS_TOKEN_EXPIRY = "7d";
export const WEB_ACCESS_TOKEN_EXPIRY_SECONDS = 7 * 24 * 60 * 60; // 7 days in seconds
export const WEB_REFRESH_TOKEN_EXPIRY_SECONDS = 30 * 24 * 60 * 60; // 30 days in seconds

export const MOBILE_ACCESS_TOKEN_EXPIRY = "30d";
export const MOBILE_ACCESS_TOKEN_EXPIRY_SECONDS = 30 * 24 * 60 * 60; // 30 days in seconds
export const MOBILE_REFRESH_TOKEN_EXPIRY_SECONDS = 180 * 24 * 60 * 60; // 180 days in seconds (sliding window)

// Backward-compatible defaults
export const ACCESS_TOKEN_EXPIRY = WEB_ACCESS_TOKEN_EXPIRY;
export const ACCESS_TOKEN_EXPIRY_SECONDS = WEB_ACCESS_TOKEN_EXPIRY_SECONDS;
export const REFRESH_TOKEN_EXPIRY_SECONDS = WEB_REFRESH_TOKEN_EXPIRY_SECONDS;

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export type AuthUserPayload = Pick<User, "id"> &
  Partial<Pick<User, "email" | "phoneNumber" | "name">>;

export const hashToken = (token: string): string =>
  crypto.createHash("sha256").update(token, "utf8").digest("hex");

// Atomically consume a refresh token record and remove its hash from the user's set
const ATOMIC_CONSUME_REFRESH_LUA = `
local val = redis.call('GET', KEYS[1])
if not val then
  return nil
end
redis.call('DEL', KEYS[1])
return val
`;

export const isMobilePlatform = (platform?: string): boolean => {
  if (!platform) return false;
  const p = platform.toLowerCase();
  return p === "ios" || p === "android" || p === "mobile";
};

export const generateAccessToken = (
  user: AuthUserPayload,
  platform?: string,
): string => {
  const isMobile = isMobilePlatform(platform);
  const expiry = isMobile ? MOBILE_ACCESS_TOKEN_EXPIRY : WEB_ACCESS_TOKEN_EXPIRY;

  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      phoneNumber: user.phoneNumber,
      platform: isMobile ? "mobile" : "web",
    },
    JWT_SECRET,
    { expiresIn: expiry },
  );
};

export const generateTokens = async (
  user: AuthUserPayload,
  platform?: string,
): Promise<AuthTokens> => {
  const isMobile = isMobilePlatform(platform);
  const accessToken = generateAccessToken(user, platform);
  const refreshToken = crypto.randomBytes(40).toString("hex");
  const tokenHash = hashToken(refreshToken);

  const refreshTokenExpirySeconds = isMobile
    ? MOBILE_REFRESH_TOKEN_EXPIRY_SECONDS
    : WEB_REFRESH_TOKEN_EXPIRY_SECONDS;
  const accessTokenExpirySeconds = isMobile
    ? MOBILE_ACCESS_TOKEN_EXPIRY_SECONDS
    : WEB_ACCESS_TOKEN_EXPIRY_SECONDS;

  const redisKey = `refresh_token:${tokenHash}`;
  const userTokensKey = `user_refresh_tokens:${user.id}`;
  const payload = JSON.stringify({
    id: user.id,
    email: user.email,
    phoneNumber: user.phoneNumber,
    platform: isMobile ? "mobile" : "web",
    createdAt: new Date().toISOString(),
    lastRefreshedAt: new Date().toISOString(),
  });

  await redis.set(redisKey, payload, "EX", refreshTokenExpirySeconds);
  await redis.sadd(userTokensKey, tokenHash);
  await redis.expire(userTokensKey, refreshTokenExpirySeconds);

  return {
    accessToken,
    refreshToken,
    expiresIn: accessTokenExpirySeconds,
  };
};

export const rotateRefreshToken = async (
  oldRefreshToken: string,
  _requestedPlatform?: string,
): Promise<AuthTokens & { user: { id: number; email?: string; phoneNumber?: string } }> => {
  const oldHash = hashToken(oldRefreshToken);
  const redisKey = `refresh_token:${oldHash}`;

  // Atomically get and delete the refresh token so concurrent callers cannot replay it
  const data = (await redis.eval(ATOMIC_CONSUME_REFRESH_LUA, 1, redisKey)) as string | null;

  if (!data) {
    throw new AppError("Invalid, revoked, or expired refresh token", 401);
  }

  const tokenData = JSON.parse(data) as {
    id: number;
    email?: string;
    phoneNumber?: string;
    platform?: string;
  };

  await redis.srem(`user_refresh_tokens:${tokenData.id}`, oldHash);

  // Preserve original issued platform so clients cannot extend web sessions via X-Client-Platform
  const platform = tokenData.platform || "web";

  // Generate a fresh token pair with sliding window for original platform
  const newTokens = await generateTokens(tokenData, platform);

  return {
    ...newTokens,
    user: tokenData,
  };
};

export const revokeRefreshToken = async (
  refreshToken: string,
): Promise<void> => {
  const tokenHash = hashToken(refreshToken);
  const redisKey = `refresh_token:${tokenHash}`;
  const data = (await redis.eval(ATOMIC_CONSUME_REFRESH_LUA, 1, redisKey)) as string | null;

  if (data) {
    const user = JSON.parse(data) as { id: number };
    await redis.srem(`user_refresh_tokens:${user.id}`, tokenHash);
  }
};

export const revokeAllUserRefreshTokens = async (
  userId: number,
): Promise<void> => {
  const userTokensKey = `user_refresh_tokens:${userId}`;
  const tokenHashes = await redis.smembers(userTokensKey);

  if (tokenHashes.length > 0) {
    const keysToDelete = tokenHashes.map((hash) => `refresh_token:${hash}`);
    await redis.del(...keysToDelete, userTokensKey);
  } else {
    await redis.del(userTokensKey);
  }
};

// Backward-compatibility helper
export const generateToken = (user: AuthUserPayload): string => {
  return generateAccessToken(user);
};

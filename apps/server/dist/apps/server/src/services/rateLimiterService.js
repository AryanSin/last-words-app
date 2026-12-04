"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkRateLimit = exports.resetInMemoryRateLimiter = void 0;
const redis_1 = __importDefault(require("../config/redis"));
const loggers_1 = require("../utils/loggers");
const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local memberId = ARGV[4]

local clearBefore = now - window

redis.call('ZREMRANGEBYSCORE', key, '-inf', clearBefore)
local currentRequests = redis.call('ZCARD', key)

if currentRequests < limit then
    redis.call('ZADD', key, now, memberId)
    redis.call('PEXPIRE', key, window)
    
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local oldestTimestamp = now
    if #oldest > 0 then
        oldestTimestamp = tonumber(oldest[2])
    end
    
    return { 1, limit - currentRequests - 1, oldestTimestamp }
else
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local oldestTimestamp = now
    if #oldest > 0 then
        oldestTimestamp = tonumber(oldest[2])
    end
    
    return { 0, 0, oldestTimestamp }
end
`;
const MAX_MEMORY_KEYS = 10000;
const inMemoryBuckets = new Map();
const checkInMemoryRateLimit = (key, limit, windowMs, now) => {
    const clearBefore = now - windowMs;
    const existing = inMemoryBuckets.get(key) || [];
    const active = existing.filter((ts) => ts > clearBefore);
    if (inMemoryBuckets.size >= MAX_MEMORY_KEYS && !inMemoryBuckets.has(key)) {
        const oldestKey = inMemoryBuckets.keys().next().value;
        if (oldestKey)
            inMemoryBuckets.delete(oldestKey);
    }
    if (active.length < limit) {
        active.push(now);
        inMemoryBuckets.set(key, active);
        const oldestTs = active[0] ?? now;
        const resetTs = oldestTs + windowMs;
        return {
            allowed: true,
            remaining: limit - active.length,
            totalLimit: limit,
            resetTimeInSeconds: Math.ceil(resetTs / 1000),
            retryAfterInSeconds: Math.max(0, Math.ceil((resetTs - now) / 1000)),
        };
    }
    inMemoryBuckets.set(key, active);
    const oldestTs = active[0] ?? now;
    const resetTs = oldestTs + windowMs;
    return {
        allowed: false,
        remaining: 0,
        totalLimit: limit,
        resetTimeInSeconds: Math.ceil(resetTs / 1000),
        retryAfterInSeconds: Math.max(0, Math.ceil((resetTs - now) / 1000)),
    };
};
const resetInMemoryRateLimiter = () => {
    inMemoryBuckets.clear();
};
exports.resetInMemoryRateLimiter = resetInMemoryRateLimiter;
const checkRateLimit = async (key, limit, windowMs) => {
    const now = Date.now();
    const uniqueMember = `${now}-${Math.random().toString(36).substring(2, 9)}`;
    const redisKey = `rate_limit:${key}`;
    try {
        const result = (await redis_1.default.eval(SLIDING_WINDOW_LUA, 1, redisKey, now.toString(), windowMs.toString(), limit.toString(), uniqueMember));
        const allowed = result[0] === 1;
        const remaining = result[1];
        const oldestTimestamp = result[2];
        const resetTimestamp = oldestTimestamp + windowMs;
        const resetTimeInSeconds = Math.ceil(resetTimestamp / 1000);
        const retryAfterInSeconds = Math.max(0, Math.ceil((resetTimestamp - now) / 1000));
        return {
            allowed,
            remaining,
            totalLimit: limit,
            resetTimeInSeconds,
            retryAfterInSeconds,
        };
    }
    catch (error) {
        loggers_1.logger.error("Rate limiter Redis error, enforcing in-memory sliding-window fallback:", error);
        return checkInMemoryRateLimit(key, limit, windowMs, now);
    }
};
exports.checkRateLimit = checkRateLimit;

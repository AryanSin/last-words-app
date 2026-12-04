"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.googleAuthService = exports.getValidGoogleAudiences = void 0;
const google_auth_library_1 = require("google-auth-library");
const env_1 = require("../config/env");
const AppError_1 = __importDefault(require("../utils/AppError"));
const loggers_1 = require("../utils/loggers");
const getValidGoogleAudiences = () => {
    const rawIds = [
        process.env.GOOGLE_CLIENT_ID ?? env_1.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_IOS_CLIENT_ID ?? env_1.GOOGLE_IOS_CLIENT_ID,
        process.env.GOOGLE_ANDROID_CLIENT_ID ?? env_1.GOOGLE_ANDROID_CLIENT_ID,
        process.env.GOOGLE_WEB_CLIENT_ID ?? env_1.GOOGLE_WEB_CLIENT_ID,
    ];
    return rawIds
        .flatMap((entry) => entry.split(","))
        .map((s) => s.trim())
        .filter(Boolean);
};
exports.getValidGoogleAudiences = getValidGoogleAudiences;
exports.googleAuthService = {
    async verifyIdToken(idToken) {
        const validAudiences = (0, exports.getValidGoogleAudiences)();
        if (validAudiences.length === 0) {
            throw new AppError_1.default("Google OAuth client audiences are not configured", 500);
        }
        const client = new google_auth_library_1.OAuth2Client(validAudiences[0]);
        try {
            const ticket = await client.verifyIdToken({
                idToken,
                audience: validAudiences.length === 1 ? validAudiences[0] : validAudiences,
            });
            const payload = ticket.getPayload();
            if (payload && payload.sub && payload.email) {
                if (payload.email_verified !== true) {
                    throw new AppError_1.default("Google account email must be verified", 401);
                }
                return {
                    googleId: payload.sub,
                    email: payload.email,
                    name: payload.name || payload.given_name,
                    picture: payload.picture,
                    emailVerified: true,
                };
            }
        }
        catch (err) {
            if (err instanceof AppError_1.default) {
                throw err;
            }
            loggers_1.logger.warn("Google OAuth client.verifyIdToken failed:", err?.message || err);
        }
        // Verified tokeninfo fallback only if audience matches validAudiences and email_verified is true
        try {
            const tokeninfoRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
            if (tokeninfoRes.ok) {
                const info = (await tokeninfoRes.json());
                const audMatches = typeof info.aud === "string" && validAudiences.includes(info.aud);
                const azpMatches = typeof info.azp === "string" && validAudiences.includes(info.azp);
                const isEmailVerified = info.email_verified === "true" || info.email_verified === true;
                if (info.sub && info.email && (audMatches || azpMatches)) {
                    if (!isEmailVerified) {
                        throw new AppError_1.default("Google account email must be verified", 401);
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
        }
        catch (err) {
            if (err instanceof AppError_1.default) {
                throw err;
            }
        }
        throw new AppError_1.default("Invalid or expired Google ID token", 401);
    },
};
exports.default = exports.googleAuthService;

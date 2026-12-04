"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const prisma_1 = __importDefault(require("../config/prisma"));
const AppError_1 = __importDefault(require("../utils/AppError"));
const authServices = {
    createUser: async (data) => {
        return await prisma_1.default.user.create({
            data,
        });
    },
    findOrCreateGoogleUser: async (googleUser) => {
        if (!googleUser.emailVerified) {
            throw new AppError_1.default("Google account email must be verified", 401);
        }
        let user = await prisma_1.default.user.findUnique({
            where: { googleId: googleUser.googleId },
        });
        if (user) {
            user = await prisma_1.default.user.update({
                where: { id: user.id },
                data: {
                    lastLoginAt: new Date(),
                    avatarUrl: user.avatarUrl || googleUser.picture,
                    name: user.name || googleUser.name,
                    isEmailVerified: true,
                },
            });
            return user;
        }
        user = await prisma_1.default.user.findUnique({
            where: { email: googleUser.email },
        });
        if (user) {
            // Prevent pre-hijacking via unverified email bound to a non-Google account
            const existingProviders = user.authProviders || [];
            if (!user.isEmailVerified && !existingProviders.includes(client_1.AuthProvider.GOOGLE)) {
                throw new AppError_1.default("An unverified account with this email already exists. Please sign in with your original method and verify your email first.", 409);
            }
            const updatedProviders = existingProviders.includes(client_1.AuthProvider.GOOGLE)
                ? existingProviders
                : [...existingProviders, client_1.AuthProvider.GOOGLE];
            user = await prisma_1.default.user.update({
                where: { id: user.id },
                data: {
                    googleId: googleUser.googleId,
                    lastLoginAt: new Date(),
                    avatarUrl: user.avatarUrl || googleUser.picture,
                    name: user.name || googleUser.name,
                    isEmailVerified: true,
                    authProviders: updatedProviders,
                },
            });
            return user;
        }
        return await prisma_1.default.user.create({
            data: {
                email: googleUser.email,
                name: googleUser.name || "Google User",
                googleId: googleUser.googleId,
                avatarUrl: googleUser.picture,
                isEmailVerified: true,
                authProviders: [client_1.AuthProvider.GOOGLE],
                lastLoginAt: new Date(),
            },
        });
    },
    findOrCreateWhatsAppUser: async (phoneNumber, name) => {
        let user = await prisma_1.default.user.findUnique({
            where: { phoneNumber },
        });
        if (user) {
            const existingProviders = user.authProviders || [];
            // Prevent pre-hijacking via unverified phoneNumber bound on another user's /users/me profile
            if (!user.isPhoneVerified && !existingProviders.includes(client_1.AuthProvider.WHATSAPP)) {
                throw new AppError_1.default("An unverified account with this phone number already exists. Please verify your phone from your existing session first.", 409);
            }
            user = await prisma_1.default.user.update({
                where: { id: user.id },
                data: {
                    lastLoginAt: new Date(),
                    name: name || user.name,
                    isPhoneVerified: true,
                },
            });
            return user;
        }
        return await prisma_1.default.user.create({
            data: {
                phoneNumber,
                name: name || "WhatsApp User",
                isPhoneVerified: true,
                authProviders: [client_1.AuthProvider.WHATSAPP],
                lastLoginAt: new Date(),
            },
        });
    },
};
exports.default = authServices;

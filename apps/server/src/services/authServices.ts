import { AuthProvider, Prisma } from "@prisma/client";
import prisma from "../config/prisma";
import { GoogleUserInfo } from "../integrations/googleAuthService";
import AppError from "../utils/AppError";

const authServices = {
  createUser: async (
    data: Prisma.XOR<Prisma.UserCreateInput, Prisma.UserUncheckedCreateInput>,
  ) => {
    return await prisma.user.create({
      data,
    });
  },

  findOrCreateGoogleUser: async (googleUser: GoogleUserInfo) => {
    if (!googleUser.emailVerified) {
      throw new AppError("Google account email must be verified", 401);
    }

    let user = await prisma.user.findUnique({
      where: { googleId: googleUser.googleId },
    });

    if (user) {
      user = await prisma.user.update({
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

    user = await prisma.user.findUnique({
      where: { email: googleUser.email },
    });

    if (user) {
      // Prevent pre-hijacking via unverified email bound to a non-Google account
      const existingProviders = user.authProviders || [];
      if (!user.isEmailVerified && !existingProviders.includes(AuthProvider.GOOGLE)) {
        throw new AppError(
          "An unverified account with this email already exists. Please sign in with your original method and verify your email first.",
          409,
        );
      }

      const updatedProviders = existingProviders.includes(AuthProvider.GOOGLE)
        ? existingProviders
        : [...existingProviders, AuthProvider.GOOGLE];

      user = await prisma.user.update({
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

    return await prisma.user.create({
      data: {
        email: googleUser.email,
        name: googleUser.name || "Google User",
        googleId: googleUser.googleId,
        avatarUrl: googleUser.picture,
        isEmailVerified: true,
        authProviders: [AuthProvider.GOOGLE],
        lastLoginAt: new Date(),
      },
    });
  },

  findOrCreateWhatsAppUser: async (phoneNumber: string, name?: string) => {
    let user = await prisma.user.findUnique({
      where: { phoneNumber },
    });

    if (user) {
      const existingProviders = user.authProviders || [];
      // Prevent pre-hijacking via unverified phoneNumber bound on another user's /users/me profile
      if (!user.isPhoneVerified && !existingProviders.includes(AuthProvider.WHATSAPP)) {
        throw new AppError(
          "An unverified account with this phone number already exists. Please verify your phone from your existing session first.",
          409,
        );
      }

      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: new Date(),
          name: name || user.name,
          isPhoneVerified: true,
        },
      });
      return user;
    }

    return await prisma.user.create({
      data: {
        phoneNumber,
        name: name || "WhatsApp User",
        isPhoneVerified: true,
        authProviders: [AuthProvider.WHATSAPP],
        lastLoginAt: new Date(),
      },
    });
  },
};

export default authServices;

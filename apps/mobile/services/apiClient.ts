import {
  googleAuthType,
  loginUserType,
  messageCreationBodyType,
  registerUserType,
  sendOtpType,
  updateMessageBodyType,
  userDefaultTriggerUpdateType,
  verifyOtpType,
} from "@shared/types/apiTypes";
import { SwitchStatusDto } from "@shared/types/userTypes";
import { Platform } from "react-native";
import { StoredUser, tokenStorage } from "./tokenStorage";

const getBaseUrl = (): string => {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  if (Platform.OS === "android") {
    // Android emulator alias for host localhost
    return "http://10.0.2.2:3000";
  }
  return "http://localhost:3000";
};

export const API_BASE_URL = getBaseUrl();

interface ApiResponse<T = any> {
  status: "success" | "fail" | "error";
  data?: T;
  message?: string;
  errors?: any;
}

type RefreshResult = {
  accessToken: string | null;
  sessionInvalid: boolean;
};

let inFlightRefreshPromise: Promise<RefreshResult> | null = null;
let sessionExpiredHandler: (() => void) | null = null;

export const setOnSessionExpired = (handler: () => void) => {
  sessionExpiredHandler = handler;
};

const triggerSessionExpired = async () => {
  await tokenStorage.clearSession();
  if (sessionExpiredHandler) {
    sessionExpiredHandler();
  }
};

/**
 * Single-flight refresh lock shared by 401 retries and background/proactive refreshes.
 * Ensures concurrent callers never replay the same single-use refresh token.
 */
const performSingleFlightRefresh = async (): Promise<RefreshResult> => {
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = (async (): Promise<RefreshResult> => {
    const refreshToken = await tokenStorage.getRefreshToken();
    if (!refreshToken) {
      return { accessToken: null, sessionInvalid: true };
    }

    try {
      const refreshResponse = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Client-Platform": Platform.OS,
        },
        body: JSON.stringify({ refreshToken }),
        signal: AbortSignal.timeout(5000),
      });

      const refreshJson: ApiResponse<{ accessToken: string; refreshToken: string }> =
        await refreshResponse.json().catch(() => ({
          status: "error",
          message: "Failed to parse refresh response",
        }));

      if (refreshResponse.ok && refreshJson.data) {
        const currentStoredRefresh = await tokenStorage.getRefreshToken();
        if (currentStoredRefresh !== refreshToken) {
          return { accessToken: null, sessionInvalid: false };
        }
        const { accessToken: newAccess, refreshToken: newRefresh } = refreshJson.data;
        await tokenStorage.saveAuthSession(newAccess, newRefresh);
        return { accessToken: newAccess, sessionInvalid: false };
      }

      const sessionInvalid =
        refreshResponse.status === 400 ||
        refreshResponse.status === 401 ||
        refreshResponse.status === 403;
      return { accessToken: null, sessionInvalid };
    } catch {
      return { accessToken: null, sessionInvalid: false };
    }
  })().finally(() => {
    inFlightRefreshPromise = null;
  });

  return inFlightRefreshPromise;
};

export const apiRequest = async <T = any>(
  endpoint: string,
  options: RequestInit = {},
  isRetry = false,
): Promise<T> => {
  const url = `${API_BASE_URL}${endpoint}`;
  const accessToken = await tokenStorage.getAccessToken();

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Client-Platform": Platform.OS,
    ...(options.headers as Record<string, string>),
  };

  if (accessToken) {
    headers["Authorization"] = `Bearer ${accessToken}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
    signal: options.signal || AbortSignal.timeout(8000),
  });

  const json: ApiResponse<T> = await response.json().catch(() => ({
    status: "error",
    message: "Failed to parse server response",
  }));

  // Handle Token Expiration and Refresh (401 Unauthorized)
  if (
    response.status === 401 &&
    !isRetry &&
    endpoint !== "/auth/login" &&
    endpoint !== "/auth/register" &&
    endpoint !== "/auth/refresh" &&
    endpoint !== "/auth/logout"
  ) {
    // Another in-flight request may have already rotated the tokens while this request was running
    const latestAccessToken = await tokenStorage.getAccessToken();
    if (latestAccessToken && latestAccessToken !== accessToken) {
      return apiRequest<T>(endpoint, options, true);
    }

    const result = await performSingleFlightRefresh();
    if (result.accessToken) {
      return apiRequest<T>(endpoint, options, true);
    }

    if (result.sessionInvalid) {
      await triggerSessionExpired();
      throw new Error("Session expired. Automatically signing out...");
    }

    throw new Error("Unable to refresh session. Please check your connection and try again.");
  }

  if (!response.ok) {
    throw new Error(json.message || "An unexpected API error occurred");
  }

  return (json.data !== undefined ? json.data : json) as T;
};

export const api = {
  auth: {
    async register(body: registerUserType) {
      return apiRequest<{ accessToken: string; refreshToken: string; user: StoredUser }>(
        "/auth/register",
        {
          method: "POST",
          body: JSON.stringify(body),
        },
      );
    },

    async login(body: loginUserType) {
      return apiRequest<{ accessToken: string; refreshToken: string; user: StoredUser }>(
        "/auth/login",
        {
          method: "POST",
          body: JSON.stringify(body),
        },
      );
    },

    async googleAuth(body: googleAuthType) {
      return apiRequest<{ accessToken: string; refreshToken: string; user: StoredUser }>(
        "/auth/google",
        {
          method: "POST",
          body: JSON.stringify(body),
        },
      );
    },

    async sendOtp(body: sendOtpType) {
      return apiRequest<{ message: string; expiresInSeconds: number }>(
        "/auth/whatsapp/send-otp",
        {
          method: "POST",
          body: JSON.stringify(body),
        },
      );
    },

    async verifyOtp(body: verifyOtpType) {
      return apiRequest<{ accessToken: string; refreshToken: string; user: StoredUser }>(
        "/auth/whatsapp/verify-otp",
        {
          method: "POST",
          body: JSON.stringify(body),
        },
      );
    },

    async checkIn(options?: { biometricVerified?: boolean; authMethod?: string }) {
      return apiRequest<{
        message: string;
        lastLoginAt: string;
        biometricVerified?: boolean;
        authMethod?: string;
      }>("/auth/check-in", {
        method: "POST",
        body: options ? JSON.stringify(options) : undefined,
      });
    },

    async refreshTokensSilently(): Promise<boolean> {
      const result = await performSingleFlightRefresh();
      if (result.accessToken) {
        return true;
      }
      if (result.sessionInvalid) {
        await triggerSessionExpired();
      }
      return false;
    },

    async logout(overrideTokens?: {
      accessToken?: string | null;
      refreshToken?: string | null;
    }) {
      const refreshToken =
        overrideTokens?.refreshToken ?? (await tokenStorage.getRefreshToken());
      const accessToken =
        overrideTokens?.accessToken ?? (await tokenStorage.getAccessToken());

      // Ensure local credentials are cleared
      await tokenStorage.clearSession();

      if (refreshToken || accessToken) {
        try {
          await fetch(`${API_BASE_URL}/auth/logout`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Client-Platform": Platform.OS,
              ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            },
            body: JSON.stringify({ refreshToken: refreshToken || "" }),
            signal: AbortSignal.timeout(2500),
          });
        } catch {
          // Ignore network errors on logout
        }
      }
    },
  },

  messages: {
    async list(page = 1, limit = 50) {
      const res = await apiRequest<any>(
        `/messages?page=${page}&limit=${limit}`,
        { method: "GET" },
      );
      const list = Array.isArray(res) ? res : res?.messages || res?.data || [];
      return {
        messages: list,
        total: list.length,
        page,
        limit,
      };
    },

    async get(id: number) {
      return apiRequest<any>(`/messages/${id}`, { method: "GET" });
    },

    async create(body: messageCreationBodyType) {
      return apiRequest<any>("/messages", {
        method: "POST",
        body: JSON.stringify(body),
      });
    },

    async update(id: number, body: updateMessageBodyType) {
      return apiRequest<any>(`/messages/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
    },

    async delete(id: number) {
      return apiRequest<any>(`/messages/${id}`, { method: "DELETE" });
    },
  },

  user: {
    async getMe() {
      return apiRequest<StoredUser>("/users/me", { method: "GET" });
    },

    async getSwitchStatus() {
      return apiRequest<SwitchStatusDto>("/users/switch-status", {
        method: "GET",
      });
    },

    async updateDefaultTrigger(body: userDefaultTriggerUpdateType) {
      return apiRequest<StoredUser>("/users/me", {
        method: "PATCH",
        body: JSON.stringify(body),
      });
    },

    async verifyPassword(password: string) {
      return apiRequest<{ verified: boolean; message: string }>(
        "/users/verify-password",
        {
          method: "POST",
          body: JSON.stringify({ password }),
        },
      );
    },
  },
};

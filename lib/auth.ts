import axios from "axios";
import Cookies from "js-cookie";
import apiClient from "@/lib/api-client";
import { clearSessionCookies, setSessionCookies } from "@/lib/session-cookies";

// Types
export interface User {
  id: string;
  email: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  subscription_tier: string;
  subscription_status: string;
  created_at?: string;
  updated_at?: string;
  last_login_at?: string;
  createdAt?: string;
  updatedAt?: string;
  lastLoginAt?: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface LoginResponse {
  user: User;
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface UpdateProfileData {
  username?: string;
  full_name?: string;
  avatar_url?: string;
}

export interface UpdateProfileResponse {
  user: User;
}

export interface CheckUsernameResponse {
  available: boolean;
}

export interface OtpResponse {
  message: string;
}

/** Store both tokens in cookies (shared with the subdomains when NEXT_PUBLIC_SESSION_COOKIE_DOMAIN is set; lib/session-cookies.ts) */
export function storeTokens(access_token: string, refresh_token: string): void {
  setSessionCookies(access_token, refresh_token);
}

/** Clear both token cookies, on this host and on the shared domain */
export function clearTokens(): void {
  clearSessionCookies();
}

// Use the shared API client (auth token attachment & 401 refresh are handled there)
const api = apiClient;

// Auth functions
export const AuthService = {
  async checkUsername(username: string): Promise<CheckUsernameResponse> {
    const response = await api.post("/auth/check-username", { username });
    return response.data;
  },

  async initiateRegistration(
    email: string,
    username: string,
    fullName: string,
  ): Promise<OtpResponse> {
    const response = await api.post("/auth/initiate-registration", {
      email,
      username,
      full_name: fullName,
    });
    return response.data;
  },

  async verifyRegistration(
    email: string,
    username: string,
    fullName: string,
    otp: string,
  ): Promise<LoginResponse> {
    try {
      const response = await api.post("/auth/verify-registration", {
        email,
        username,
        full_name: fullName,
        otp,
      });

      const { access_token, refresh_token, user } = response.data;

      if (!access_token || !refresh_token) {
        throw new Error("Invalid response from server: missing tokens");
      }

      storeTokens(access_token, refresh_token);

      return {
        user,
        access_token,
        refresh_token,
        token_type: "Bearer",
        expires_in: response.data.expires_in,
      };
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const errorMessage =
          error.response?.data?.message || "Failed to verify registration";
        throw new Error(errorMessage);
      }
      throw error;
    }
  },

  async initiateLogin(email: string): Promise<OtpResponse> {
    const response = await api.post("/auth/initiate-login", { email });
    return response.data;
  },

  async verifyLogin(email: string, otp: string): Promise<LoginResponse> {
    try {
      const response = await api.post("/auth/verify-login", { email, otp });

      const { access_token, refresh_token, user } = response.data;

      if (!access_token || !refresh_token) {
        throw new Error("Invalid response from server: missing tokens");
      }

      storeTokens(access_token, refresh_token);

      return {
        user,
        access_token,
        refresh_token,
        token_type: "Bearer",
        expires_in: response.data.expires_in,
      };
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const errorMessage =
          error.response?.data?.message || "Failed to verify login";
        throw new Error(errorMessage);
      }
      throw error;
    }
  },

  async initiateEmailChange(newEmail: string): Promise<OtpResponse> {
    const response = await api.post("/auth/initiate-email-change", {
      new_email: newEmail,
    });
    return response.data;
  },

  async verifyEmailChange(
    newEmail: string,
    otp: string,
  ): Promise<{ message: string; email: string }> {
    try {
      const response = await api.post("/auth/verify-email-change", {
        new_email: newEmail,
        otp,
      });
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const errorMessage =
          error.response?.data?.message || "Failed to verify email change";
        throw new Error(errorMessage);
      }
      throw error;
    }
  },

  async logout(): Promise<void> {
    const refreshToken = Cookies.get("refreshToken");

    if (refreshToken) {
      try {
        await api.post("/auth/logout", { refresh_token: refreshToken });
      } catch {
        // Clear tokens regardless of API call result
      }
    }

    clearTokens();
  },

  async getCurrentUser(): Promise<User | null> {
    try {
      const response = await api.get("/users/me");
      return response.data;
    } catch {
      return null;
    }
  },

  isAuthenticated(): boolean {
    return !!Cookies.get("accessToken");
  },

  getAccessToken(): string | null {
    return Cookies.get("accessToken") || null;
  },

  async updateProfile(data: UpdateProfileData): Promise<UpdateProfileResponse> {
    try {
      const response = await api.patch("/users/me", data);
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const errorMessage =
          error.response?.data?.message || "Failed to update profile";
        throw new Error(errorMessage);
      }
      throw error;
    }
  },
};

export default AuthService;

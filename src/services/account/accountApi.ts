import type { ProfileFavorites } from "../../domain/account/favorites";
import type { ScoreScale, ScoreStep } from "../../domain/tracker/score";

export interface AccountUser {
  id: string;
  email: string;
  username: string;
  provider: string;
  avatarId: string;
  avatarUrl?: string;
  bannerId: string;
  bannerUrl?: string;
  scoreStep: ScoreStep;
  scoreScale: ScoreScale;
  favorites: ProfileFavorites;
}

interface ApiResult {
  error?: string;
  message?: string;
  user?: AccountUser | null;
}

async function request(
  path: string,
  options: { method?: string; body?: unknown; expectedUserId?: string } = {}
): Promise<ApiResult> {
  try {
    const response = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "same-origin",
      signal: AbortSignal.timeout(15000),
      headers: {
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(options.expectedUserId ? { "X-Banime-User": options.expectedUserId } : {})
      },
      body:
        options.body === undefined
          ? undefined
          : JSON.stringify(options.body)
    });
    const contentType = response.headers.get("content-type")?.toLowerCase();
    if (!contentType?.startsWith("application/json")) {
      return {
        error: import.meta.env.DEV
          ? "The account API is not running. Use vercel dev for local account testing."
          : "Account services returned an invalid response."
      };
    }
    const value = (await response.json()) as unknown;
    const data =
      typeof value === "object" && value !== null && !Array.isArray(value)
        ? (value as ApiResult)
        : {};
    if (!response.ok) {
      return { error: data.error ?? "The request could not be completed." };
    }
    return data;
  } catch {
    return { error: "Account services could not be reached." };
  }
}

export const accountApi = {
  session: () => request("/api/auth/session"),
  signIn: (identifier: string, password: string) =>
    request("/api/auth/login", {
      method: "POST",
      body: { identifier, password }
    }),
  signUp: (email: string, username: string, password: string) =>
    request("/api/auth/signup", {
      method: "POST",
      body: { email, username, password }
    }),
  verifyEmail: (email: string, code: string) =>
    request("/api/auth/verify-email", {
      method: "POST",
      body: { email, code }
    }),
  resendVerification: (email: string) =>
    request("/api/auth/resend-verification", {
      method: "POST",
      body: { email }
    }),
  requestPasswordReset: (email: string) =>
    request("/api/auth/forgot-password", {
      method: "POST",
      body: { email }
    }),
  resetPassword: (email: string, code: string, password: string) =>
    request("/api/auth/reset-password", {
      method: "POST",
      body: { email, code, password }
    }),
  forUser: accountActions
};

function accountActions(expectedUserId?: string) {
  function send(path: string, options: { method?: string; body?: unknown } = {}) {
    if (!expectedUserId) return Promise.resolve<ApiResult>({ error: "Authentication required." });
    return request(path, { ...options, expectedUserId });
  }
  return {
    signOutOtherSessions: () =>
      send("/api/auth/sessions-others", { method: "POST" }),
    updateUsername: (username: string) =>
      send("/api/auth/username", {
        method: "POST",
        body: { username }
      }),
    updateAvatar: (avatarId: string) =>
      send("/api/auth/avatar", {
        method: "POST",
        body: { avatarId }
      }),
    updateBanner: (bannerId: string) =>
      send("/api/auth/banner", {
        method: "POST",
        body: { bannerId }
      }),
    uploadProfileMedia: (kind: "avatar" | "banner", dataUrl: string) =>
      send("/api/auth/profile-media", {
        method: "POST",
        body: { kind, dataUrl }
      }),
    updateScoringPreferences: (scoreStep: ScoreStep, scoreScale: ScoreScale) =>
      send("/api/auth/preferences", {
        method: "POST",
        body: { scoreStep, scoreScale }
      }),
    updateFavorites: (favorites: ProfileFavorites) =>
      send("/api/auth/favorites", {
        method: "POST",
        body: { favorites }
      }),
    deleteAccount: (confirmation: string) =>
      send("/api/auth/delete-account", {
        method: "POST",
        body: { confirmation }
      }),
    signOut: () => send("/api/auth/logout", { method: "POST" })
  };
}

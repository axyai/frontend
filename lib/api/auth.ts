import Cookies from "js-cookie";
import { apiFetch } from "@/lib/api/http";
import { clearTokens, storeTokens } from "@/lib/auth";
import type { AccountUser } from "@/lib/api/account";

/* Sign-in and sign-up against the backend's /auth routes, which are passwordless: an emailed six-digit code for both. `initiate*` sends the code (and mail), `verify*` trades a right code for the token pair, which is stored in the cookies lib/auth.ts and lib/api-client.ts already use. */

export type TokenPair = { user: AccountUser; access_token: string; refresh_token: string; token_type: string; expires_in: number };

export const checkUsername = (username: string, signal?: AbortSignal) =>
  apiFetch<{ available: boolean }>("/auth/check-username", { method: "POST", body: { username }, auth: false, signal });

export const initiateLogin = (email: string) => apiFetch<{ message: string }>("/auth/initiate-login", { method: "POST", body: { email }, auth: false });

export const initiateRegistration = (email: string, username: string, fullName: string) =>
  apiFetch<{ message: string }>("/auth/initiate-registration", { method: "POST", body: { email, username, full_name: fullName }, auth: false });

function keep(pair: TokenPair) {
  if (!pair?.access_token || !pair?.refresh_token) throw new Error("The server did not send a session. Try again.");
  storeTokens(pair.access_token, pair.refresh_token);
  return pair;
}

/* What the email step answers for an account with two-factor on: no session yet, only a challenge to answer with the authenticator (good for five minutes and five tries). */
export type TwoFactorChallenge = { two_factor_required: true; challenge_token: string; expires_in: number };

/* A right email code signs the person in, unless their account has two-factor on: then the challenge comes back and nothing is stored until verifyTwoFactor. */
export const verifyLogin = async (email: string, otp: string): Promise<TokenPair | TwoFactorChallenge> => {
  const answer = await apiFetch<TokenPair | TwoFactorChallenge>("/auth/verify-login", { method: "POST", body: { email, otp }, auth: false });
  if ("two_factor_required" in answer && answer.two_factor_required) return answer;
  return keep(answer as TokenPair);
};

/* The second step: the challenge, with a six-digit authenticator code or one of the backup codes. */
export const verifyTwoFactor = async (challengeToken: string, code: string) =>
  keep(await apiFetch<TokenPair>("/auth/verify-two-factor", { method: "POST", body: { challenge_token: challengeToken, code }, auth: false }));

export const verifyRegistration = async (email: string, username: string, fullName: string, otp: string) =>
  keep(await apiFetch<TokenPair>("/auth/verify-registration", { method: "POST", body: { email, username, full_name: fullName, otp }, auth: false }));

/* Ends this session on the server, then forgets the tokens whatever the server said, so signing out always works on this device. */
export async function logout() {
  const refresh = Cookies.get("refreshToken");
  try {
    if (refresh) await apiFetch<{ message: string }>("/auth/logout", { method: "POST", body: { refresh_token: refresh } });
  } catch {
    /* The tokens are cleared below either way. */
  } finally {
    clearTokens();
  }
}

import { checkUsername, initiateLogin, initiateRegistration, verifyLogin, verifyRegistration, verifyTwoFactor } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/http";

/* Axya's sign-in and sign-up as AuthFlow runs them: passwordless, an emailed six-digit code for both. Each refusal from the backend is turned into an AuthRefusal that says which field it belongs to (the address, the username, the code, or the form as a whole), keeping the server's own sentence, so the flow can put it in the right place and offer the right way on (sign up with this address, sign in instead, try again). */

export type AuthMode = "sign-in" | "sign-up";
export type AuthDetails = { fullName: string; username: string };
export type AuthField = "email" | "username" | "code" | "form";

export class AuthRefusal extends Error {
  readonly field: AuthField;
  /* Seconds before another code may be sent, when the server said so. */
  readonly cooldown?: number;
  /* The other way in, offered beside the message with the address carried over. */
  readonly suggest?: AuthMode;
  /* The request never reached the server: the flow offers Try again. */
  readonly unreachable: boolean;
  constructor(message: string, field: AuthField, extra: { cooldown?: number; suggest?: AuthMode; unreachable?: boolean } = {}) {
    super(message);
    this.name = "AuthRefusal";
    this.field = field;
    this.cooldown = extra.cooldown;
    this.suggest = extra.suggest;
    this.unreachable = extra.unreachable ?? false;
  }
}

export type AuthHandlers = {
  /* Sends a code to the address (and mail). Rejects with an AuthRefusal. */
  requestCode: (mode: AuthMode, email: string, details?: AuthDetails) => Promise<void>;
  /* Checks the emailed code; on success the session is stored. For an account with two-factor on it resolves with a challenge instead, and the session waits for verifyTwoFactor. Rejects with an AuthRefusal. */
  verifyCode: (mode: AuthMode, email: string, code: string, details?: AuthDetails) => Promise<void | { challenge: string }>;
  /* Answers the challenge with an authenticator code or a backup code; on success the session is stored. Rejects with an AuthRefusal: field "code" for a wrong code, "form" when the challenge ran out and the sign-in starts again. */
  verifyTwoFactor: (challenge: string, code: string) => Promise<void>;
  /* Whether a username is free. Rejects when it could not be checked. */
  checkUsername: (username: string, signal?: AbortSignal) => Promise<boolean>;
};

const UNREACHABLE = "Axya could not be reached. Check your connection, then try again.";
const mentionsUsername = (message: string) => /username/i.test(message);

function refusalOf(reason: unknown, stage: "request" | "verify", mode: AuthMode): AuthRefusal {
  if (reason instanceof AuthRefusal) return reason;
  if (!(reason instanceof ApiError)) return new AuthRefusal(reason instanceof Error && reason.message ? reason.message : "Something went wrong. Try again.", "form");
  const { status, message, body } = reason;
  if (reason.unreachable) return new AuthRefusal(UNREACHABLE, "form", { unreachable: true });
  const seconds = typeof body?.secondsRemaining === "number" ? body.secondsRemaining : undefined;
  if (seconds !== undefined) return new AuthRefusal("A code was sent to this address a moment ago.", "form", { cooldown: seconds });
  /* The limits on sending codes (to one address, or from one connection) word their own wait; the per-minute limit on every route does not. */
  if (status === 429) return new AuthRefusal(body?.code === "rate_limited" && message ? message : "Too many tries from this connection. Wait a minute, then try again.", stage === "verify" ? "code" : "form");
  if (status >= 500) return new AuthRefusal(`Axya could not ${stage === "verify" ? "check the code" : "send a code"} just now. Try again in a moment.`, "form", { unreachable: true });
  if (stage === "request") {
    if (mode === "sign-in" && status === 401) return new AuthRefusal(message, "email", { suggest: "sign-up" });
    if (status === 409) return mentionsUsername(message) ? new AuthRefusal(message, "username") : new AuthRefusal(message, "email", { suggest: "sign-in" });
    if (status === 400) return new AuthRefusal(message, mode === "sign-up" && mentionsUsername(message) ? "username" : "email");
    return new AuthRefusal(message, "form");
  }
  if (status === 401 || status === 400) return new AuthRefusal(message, /mismatch/i.test(message) ? "form" : "code");
  if (status === 409) return new AuthRefusal(message, "form", { suggest: "sign-in" });
  return new AuthRefusal(message, "form");
}

export const axyaAuth: AuthHandlers = {
  async requestCode(mode, email, details) {
    try {
      if (mode === "sign-in") await initiateLogin(email.trim());
      else await initiateRegistration(email.trim(), details?.username ?? "", details?.fullName.trim() ?? "");
    } catch (reason) {
      throw refusalOf(reason, "request", mode);
    }
  },
  async verifyCode(mode, email, code, details) {
    try {
      if (mode === "sign-in") {
        const answer = await verifyLogin(email.trim(), code);
        if ("two_factor_required" in answer) return { challenge: answer.challenge_token };
      } else await verifyRegistration(email.trim(), details?.username ?? "", details?.fullName.trim() ?? "", code);
    } catch (reason) {
      throw refusalOf(reason, "verify", mode);
    }
  },
  async verifyTwoFactor(challenge, code) {
    try {
      await verifyTwoFactor(challenge, code.trim());
    } catch (reason) {
      const refusal = refusalOf(reason, "verify", "sign-in");
      /* The challenge itself ran out or took too many wrong codes: the server says to start again, and no code will help. */
      if (refusal.field === "code" && /start again/i.test(refusal.message)) throw new AuthRefusal(refusal.message, "form");
      throw refusal;
    }
  },
  async checkUsername(username, signal) {
    const { available } = await checkUsername(username, signal);
    return available;
  },
};

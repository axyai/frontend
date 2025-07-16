import { apiFetch } from "@/lib/api/http";

/* The signed-in person's own account: /users/me and what hangs off it (two-factor, sessions), plus the upload address for a profile picture. Field names are the backend's (snake_case). */

export type AccountUser = {
  id: string;
  email: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  bio?: string | null;
  subscription_tier?: string;
  subscription_status?: string;
  created_at?: string;
};

export type ProfilePatch = Partial<{ full_name: string; username: string; bio: string; avatar_url: string }>;

export type SecurityState = { two_factor_enabled: boolean; backup_codes_remaining: number };

export type SessionRow = {
  id: string;
  device_name: string | null;
  browser: string | null;
  os: string | null;
  ip_address: string | null;
  location: string | null;
  last_active: string;
  created_at: string;
  is_current: boolean;
};

export const readMe = (signal?: AbortSignal) => apiFetch<AccountUser>("/users/me", { signal });
export const updateMe = (patch: ProfilePatch) => apiFetch<AccountUser>("/users/me", { method: "PATCH", body: patch });
export const deleteMe = () => apiFetch<{ message: string }>("/users/me", { method: "DELETE" });

export const readSecurity = () => apiFetch<SecurityState>("/users/me/security");
/* Starts a setup: the server keeps a new secret (not on yet) and returns it with its own QR image. */
export const beginTwoFactor = () => apiFetch<{ secret: string; qrCode: string }>("/users/me/2fa/setup", { method: "POST" });
/* A right code from the authenticator turns two-factor on and returns the backup codes, once. */
export const confirmTwoFactor = (token: string) => apiFetch<{ enabled: boolean; backupCodes: string[] }>("/users/me/2fa/verify", { method: "POST", body: { token } });
export const disableTwoFactor = (token: string) => apiFetch<{ disabled: boolean }>("/users/me/2fa/disable", { method: "POST", body: { token } });
export const regenerateBackupCodes = (token: string) => apiFetch<{ backupCodes: string[] }>("/users/me/2fa/backup-codes/regenerate", { method: "POST", body: { token } });

export const listSessions = () => apiFetch<SessionRow[]>("/users/me/sessions");
export const endSession = (id: string) => apiFetch<{ message: string }>(`/users/me/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
/* Ends every session but the one asking, in one request: each other device is signed out at its next request. */
export const endOtherSessions = () => apiFetch<{ message: string }>("/users/me/sessions", { method: "DELETE" });

/* A one-hour address to put a profile picture at, and the address it will be read from. */
export const profilePictureUpload = (file: File) =>
  apiFetch<{ uploadUrl: string; s3Key: string; s3Url: string }>("/storage/presigned-url", { method: "POST", query: { profile: "true" }, body: { fileName: file.name || "avatar", fileType: file.type, fileSize: file.size } });

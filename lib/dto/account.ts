/* The shapes the account pages read: the profile, its avatar, and the security page's sessions and connections. */
export const ACCOUNT_AVATAR_STYLES = ["gradient", "dither", "pixel", "blob", "initials", "photo"] as const;
export type Provider = "google" | "apple" | "github" | "forgejo" | "orcid" | "dropbox" | "google_drive";

export type AccountUsername = string;

export type SecurityDto = {
  email: string;
  twoFactor: boolean;
  sessions: { id: string; device: string; place: string; ip: string; method: string; signedInAt: string; lastActiveAt: string; current: boolean }[];
  connections: { provider: Provider; detail: string }[];
};

export type AccountAvatarStyle = (typeof ACCOUNT_AVATAR_STYLES)[number];

export type AccountAvatar = { style: AccountAvatarStyle; src?: string };

export type ProfileDto = { id: string; name: string; username: string; email: string; initials: string; bio: string | null; affiliation: string | null; location: string | null; avatar: AccountAvatar; createdAt: string };

"use client";

import { useSyncExternalStore } from "react";
import type { AvatarVariant } from "@razzui/ui/people/Avatar";
import type { AvatarChoice, AvatarStyle } from "@razzui/ui/people/AvatarPicker";
import { profilePictureUpload, updateMe, type AccountUser } from "@/lib/api/account";
import { ApiError } from "@/lib/api/http";
import { setAccountUser, useAccount } from "@/lib/account/useAccount";

/* The signed-in person's face, for every avatar drawn of them (the profile menu, Settings, hover cards). A photo is the account's `avatar_url`, uploaded through the profile-picture upload address and saved with PATCH /users/me. A generated style (gradient, dither, pixel, blob, initials) has no field on the account yet, so it is kept on this device, per account, and choosing one clears the photo on the account. Anyone else's face is unknown here and draws the generated gradient. Precedence everywhere: a host's own `src` or `variant`, then the saved face, then the generated gradient. */

const GENERATED: readonly AvatarStyle[] = ["gradient", "dither", "pixel", "blob", "initials"];
const storageKey = (id: string) => `axya-avatar-style:${id}`;

let styles: Record<string, AvatarStyle> = {};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const none: Record<string, AvatarStyle> = {};

function styleOf(id: string): AvatarStyle {
  if (styles[id]) return styles[id];
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(storageKey(id));
  } catch {
    stored = null;
  }
  const style = stored && (GENERATED as readonly string[]).includes(stored) ? (stored as AvatarStyle) : "gradient";
  styles = { ...styles, [id]: style };
  return style;
}

function keepStyle(id: string, style: AvatarStyle) {
  styles = { ...styles, [id]: style };
  try {
    window.localStorage.setItem(storageKey(id), style);
  } catch {
    /* Storage blocked: the choice lasts for this page. */
  }
  emit();
}

/* The face of an account as a picker choice. */
export function faceOf(user: AccountUser): AvatarChoice {
  if (user.avatar_url) return { style: "photo", src: user.avatar_url };
  return { style: typeof window === "undefined" ? "gradient" : styleOf(user.id) };
}

const names = (user: AccountUser) => [user.id, user.email, user.username, `@${user.username}`, user.full_name].map((value) => value?.toLowerCase());

/* The saved face of whoever `key` names when that is the signed-in person, else undefined. */
export function useAccountFace(key: string | null | undefined): AvatarChoice | undefined {
  const { user } = useAccount();
  useSyncExternalStore(subscribe, () => styles, () => none);
  if (!user || !key) return undefined;
  return names(user).includes(key.trim().toLowerCase()) ? faceOf(user) : undefined;
}

/* Avatar props for a face: the host's own `src` or `variant` when it gives either, else the saved face, else nothing (the generated gradient). */
export function faceProps(saved: AvatarChoice | undefined, own: { src?: string; variant?: AvatarVariant } = {}): { src?: string; variant?: AvatarVariant } {
  if (own.src !== undefined || own.variant !== undefined) return own;
  if (!saved) return {};
  return saved.style === "photo" ? { src: saved.src } : { variant: saved.style };
}

/* Uploads a photo the picker handed over (an object URL) to the address the backend signs, and answers the address it will be read from. */
async function uploadPhoto(src: string): Promise<string> {
  const blob = await fetch(src).then((response) => response.blob());
  const type = blob.type || "image/png";
  const file = new File([blob], `avatar.${type.split("/")[1] || "png"}`, { type });
  const { uploadUrl, s3Url } = await profilePictureUpload(file);
  let response: Response;
  try {
    response = await fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": type } });
  } catch {
    throw new ApiError(0, "The photo could not be uploaded. Check your connection, then try again.");
  }
  if (!response.ok) throw new ApiError(response.status, "The photo could not be uploaded. Try again.");
  return s3Url;
}

/* Saves the signed-in person's face, shown at once: a photo is uploaded and becomes the account's picture; a generated style is kept on this device and clears the account's picture. A refusal puts the face before back and rejects with the server's sentence. */
export async function saveAccountFace(user: AccountUser, choice: AvatarChoice): Promise<AccountUser> {
  const beforeStyle = styleOf(user.id);
  if (choice.style === "photo" && choice.src) {
    setAccountUser({ ...user, avatar_url: choice.src });
    try {
      const url = await uploadPhoto(choice.src);
      const saved = await updateMe({ avatar_url: url });
      setAccountUser(saved);
      return saved;
    } catch (reason) {
      setAccountUser(user);
      throw reason;
    } finally {
      if (choice.src.startsWith("blob:")) URL.revokeObjectURL(choice.src);
    }
  }
  keepStyle(user.id, choice.style);
  if (!user.avatar_url) return user;
  setAccountUser({ ...user, avatar_url: null });
  try {
    const saved = await updateMe({ avatar_url: "" });
    setAccountUser(saved);
    return saved;
  } catch (reason) {
    keepStyle(user.id, beforeStyle);
    setAccountUser(user);
    throw reason;
  }
}

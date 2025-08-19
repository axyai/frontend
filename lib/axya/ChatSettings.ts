"use client";

/* Per-chat settings from Axya's ChatSettingsModal: the model and version the backend stores on the chat (model_id, model_version), and the three preferences the frontend keeps beside them (auto titles, notifications, typing indicators). The title stays on the chat itself in SidebarState. Module memory only: survives hash navigation, not reload, and nothing is sent anywhere. */

export type AxyaChatSettings = {
  model: string;
  modelVersion: string;
  autoTitles: boolean;
  notifications: boolean;
  typingIndicators: boolean;
};

export const defaultAxyaChatSettings: AxyaChatSettings = {
  model: "axya-r1",
  modelVersion: "1.0",
  autoTitles: true,
  notifications: true,
  typingIndicators: true,
};

const saved = new Map<string, AxyaChatSettings>();

export function axyaChatSettings(chatId: string): AxyaChatSettings {
  return saved.get(chatId) ?? defaultAxyaChatSettings;
}

export function saveAxyaChatSettings(chatId: string, settings: AxyaChatSettings) {
  saved.set(chatId, settings);
}

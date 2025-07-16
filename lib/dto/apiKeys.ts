/* The shapes of programmatic API keys. A key's secret is shown once, when it is made. */
export const API_KEY_PRODUCTS = ["axya", "texer"] as const;

export type ApiKeyProduct = (typeof API_KEY_PRODUCTS)[number];

export type ApiKeyDto = { id: string; name: string; prefix: string; lastFour: string; lastUsedAt: string | null; createdAt: string };

export type CreatedApiKeyDto = { key: ApiKeyDto; secret: string };

import { createHash, randomBytes } from "node:crypto";

export const API_KEY_PREFIX = "aq_live_";
export const API_KEY_SECRET_BYTES = 32;
export const API_KEY_PREFIX_DISPLAY_LENGTH = 8;

const API_KEY_PATTERN = /^aq_live_[A-Za-z0-9_-]{43}$/;

export interface GeneratedApiKey {
  token: string;
  prefix: string;
  hash: string;
}

export function hashApiKey(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isApiKeyFormat(token: string): boolean {
  return API_KEY_PATTERN.test(token);
}

export function generateApiKey(): GeneratedApiKey {
  const token = `${API_KEY_PREFIX}${randomBytes(API_KEY_SECRET_BYTES).toString("base64url")}`;

  return {
    token,
    prefix: token.slice(0, API_KEY_PREFIX.length + API_KEY_PREFIX_DISPLAY_LENGTH),
    hash: hashApiKey(token),
  };
}

export function parseBearerToken(header: string | null): string | null {
  if (!header) {
    return null;
  }

  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

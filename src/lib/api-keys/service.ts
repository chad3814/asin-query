import "server-only";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { apiKeys, type ApiKeyRow } from "@/lib/db/schema";
import {
  API_KEY_MONTHLY_LIMIT,
  API_KEY_NAME_MAX_LENGTH,
  API_KEY_RATE_LIMIT_PER_MINUTE,
  MAX_ACTIVE_API_KEYS,
} from "@/lib/limits";
import { generateApiKey, hashApiKey, isApiKeyFormat } from "./keys";

export interface ApiKeySummary {
  id: string;
  name: string;
  keyPrefix: string;
  monthlyLimit: number;
  rateLimitPerMinute: number;
  requestsUsed: number;
  periodStart: Date;
  rateWindowStart: Date | null;
  rateWindowCount: number;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export type CreateApiKeyOutcome =
  | { ok: true; apiKey: ApiKeySummary; token: string }
  | { ok: false; reason: "too_many_keys" | "invalid_name" };

const summaryColumns = {
  id: apiKeys.id,
  name: apiKeys.name,
  keyPrefix: apiKeys.keyPrefix,
  monthlyLimit: apiKeys.monthlyLimit,
  rateLimitPerMinute: apiKeys.rateLimitPerMinute,
  requestsUsed: apiKeys.requestsUsed,
  periodStart: apiKeys.periodStart,
  rateWindowStart: apiKeys.rateWindowStart,
  rateWindowCount: apiKeys.rateWindowCount,
  lastUsedAt: apiKeys.lastUsedAt,
  revokedAt: apiKeys.revokedAt,
  createdAt: apiKeys.createdAt,
};

function toSummary(row: ApiKeySummary): ApiKeySummary {
  return row;
}

export async function listApiKeysForUser(userId: string): Promise<ApiKeySummary[]> {
  const rows = await getDb()
    .select(summaryColumns)
    .from(apiKeys)
    .where(eq(apiKeys.userId, userId))
    .orderBy(desc(apiKeys.createdAt));

  return rows.map(toSummary);
}

export async function createApiKeyForUser(
  userId: string,
  nameInput: string,
): Promise<CreateApiKeyOutcome> {
  const name = nameInput.trim();

  if (name.length === 0 || name.length > API_KEY_NAME_MAX_LENGTH) {
    return { ok: false, reason: "invalid_name" };
  }

  const [active] = await getDb()
    .select({ value: count() })
    .from(apiKeys)
    .where(and(eq(apiKeys.userId, userId), isNull(apiKeys.revokedAt)));

  if ((active?.value ?? 0) >= MAX_ACTIVE_API_KEYS) {
    return { ok: false, reason: "too_many_keys" };
  }

  const generated = generateApiKey();
  const [row] = await getDb()
    .insert(apiKeys)
    .values({
      userId,
      name,
      keyPrefix: generated.prefix,
      keyHash: generated.hash,
      monthlyLimit: API_KEY_MONTHLY_LIMIT,
      rateLimitPerMinute: API_KEY_RATE_LIMIT_PER_MINUTE,
      periodStart: new Date(),
    })
    .returning(summaryColumns);

  if (!row) {
    throw new Error("Failed to create the API key.");
  }

  return { ok: true, apiKey: row, token: generated.token };
}

export async function revokeApiKeyForUser(
  userId: string,
  apiKeyId: string,
): Promise<boolean> {
  const [row] = await getDb()
    .update(apiKeys)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(apiKeys.id, apiKeyId),
        eq(apiKeys.userId, userId),
        isNull(apiKeys.revokedAt),
      ),
    )
    .returning({ id: apiKeys.id });

  return Boolean(row);
}

export interface ActiveApiKey {
  id: string;
  userId: string;
  name: string;
}

export async function findActiveApiKeyByToken(token: string): Promise<ActiveApiKey | null> {
  if (!isApiKeyFormat(token)) {
    return null;
  }

  const [row] = await getDb()
    .select({
      id: apiKeys.id,
      userId: apiKeys.userId,
      name: apiKeys.name,
    })
    .from(apiKeys)
    .where(and(eq(apiKeys.keyHash, hashApiKey(token)), isNull(apiKeys.revokedAt)))
    .limit(1);

  return row ?? null;
}

export type ApiKeyRowForQuota = Pick<
  ApiKeyRow,
  | "id"
  | "monthlyLimit"
  | "rateLimitPerMinute"
  | "requestsUsed"
  | "periodStart"
  | "rateWindowStart"
  | "rateWindowCount"
  | "revokedAt"
>;

import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { apiKeys } from "@/lib/db/schema";

const MINUTE_MS = 60_000;

export interface ApiQuotaSnapshot {
  requestsUsed: number;
  monthlyLimit: number;
  requestsRemaining: number;
  rateWindowCount: number;
  rateLimitPerMinute: number;
  rateRemaining: number;
  periodStart: Date;
  rateWindowStart: Date | null;
  quotaResetAt: Date;
  rateResetAt: Date;
}

export type ApiLimitReason =
  | "monthly_quota_exceeded"
  | "rate_limit_exceeded"
  | "key_unavailable";

export type ConsumeApiRequestResult =
  | { allowed: true; quota: ApiQuotaSnapshot }
  | { allowed: false; reason: ApiLimitReason; quota: ApiQuotaSnapshot | null };

interface QuotaFields {
  monthlyLimit: number;
  rateLimitPerMinute: number;
  requestsUsed: number;
  periodStart: Date;
  rateWindowStart: Date | null;
  rateWindowCount: number;
}

export function getMonthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function getNextMonthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

export function getMinuteBucket(now: Date): Date {
  return new Date(Math.floor(now.getTime() / MINUTE_MS) * MINUTE_MS);
}

export function getEffectiveMonthlyUsage(
  key: Pick<QuotaFields, "requestsUsed" | "periodStart">,
  now: Date,
): number {
  return key.periodStart.getTime() < getMonthStart(now).getTime() ? 0 : key.requestsUsed;
}

function snapshotFromStored(
  row: QuotaFields,
  now: Date,
  minuteBucket: Date,
): ApiQuotaSnapshot {
  const monthStart = getMonthStart(now);
  const rateCutoff = new Date(now.getTime() - MINUTE_MS);
  const currentPeriod = row.periodStart.getTime() >= monthStart.getTime();
  const currentRateWindow =
    row.rateWindowStart !== null && row.rateWindowStart.getTime() > rateCutoff.getTime();
  const requestsUsed = currentPeriod ? row.requestsUsed : 0;
  const rateWindowStart = currentRateWindow ? row.rateWindowStart : null;
  const rateWindowCount = currentRateWindow ? row.rateWindowCount : 0;

  return {
    requestsUsed,
    monthlyLimit: row.monthlyLimit,
    requestsRemaining: Math.max(row.monthlyLimit - requestsUsed, 0),
    rateWindowCount,
    rateLimitPerMinute: row.rateLimitPerMinute,
    rateRemaining: Math.max(row.rateLimitPerMinute - rateWindowCount, 0),
    periodStart: currentPeriod ? row.periodStart : monthStart,
    rateWindowStart,
    quotaResetAt: getNextMonthStart(now),
    rateResetAt: new Date(
      (rateWindowStart?.getTime() ?? minuteBucket.getTime()) + MINUTE_MS,
    ),
  };
}

function snapshotFromUpdated(
  row: QuotaFields,
  now: Date,
): ApiQuotaSnapshot {
  const bucket = getMinuteBucket(now);
  const rateWindowStart = row.rateWindowStart ?? bucket;

  return {
    requestsUsed: row.requestsUsed,
    monthlyLimit: row.monthlyLimit,
    requestsRemaining: Math.max(row.monthlyLimit - row.requestsUsed, 0),
    rateWindowCount: row.rateWindowCount,
    rateLimitPerMinute: row.rateLimitPerMinute,
    rateRemaining: Math.max(row.rateLimitPerMinute - row.rateWindowCount, 0),
    periodStart: row.periodStart,
    rateWindowStart: row.rateWindowStart,
    quotaResetAt: getNextMonthStart(now),
    rateResetAt: new Date(rateWindowStart.getTime() + MINUTE_MS),
  };
}

/**
 * Atomically consumes one monthly request and one per-minute request slot.
 * Concurrent requests cannot overrun either limit because both guards are part
 * of the UPDATE's WHERE clause.
 */
export async function consumeApiRequest(
  apiKeyId: string,
  now = new Date(),
): Promise<ConsumeApiRequestResult> {
  const monthStart = getMonthStart(now);
  const minuteBucket = getMinuteBucket(now);
  const rateCutoff = new Date(now.getTime() - MINUTE_MS);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const [updated] = await getDb()
      .update(apiKeys)
      .set({
        periodStart: sql`case when ${apiKeys.periodStart} < ${monthStart} then ${monthStart} else ${apiKeys.periodStart} end`,
        requestsUsed: sql`case when ${apiKeys.periodStart} < ${monthStart} then 1 else ${apiKeys.requestsUsed} + 1 end`,
        rateWindowStart: sql`case when ${apiKeys.rateWindowStart} is null or ${apiKeys.rateWindowStart} <= ${rateCutoff} then ${minuteBucket} else ${apiKeys.rateWindowStart} end`,
        rateWindowCount: sql`case when ${apiKeys.rateWindowStart} is null or ${apiKeys.rateWindowStart} <= ${rateCutoff} then 1 else ${apiKeys.rateWindowCount} + 1 end`,
        lastUsedAt: now,
      })
      .where(
        and(
          eq(apiKeys.id, apiKeyId),
          isNull(apiKeys.revokedAt),
          sql`(${apiKeys.periodStart} < ${monthStart} or ${apiKeys.requestsUsed} < ${apiKeys.monthlyLimit})`,
          sql`(${apiKeys.rateWindowStart} is null or ${apiKeys.rateWindowStart} <= ${rateCutoff} or ${apiKeys.rateWindowCount} < ${apiKeys.rateLimitPerMinute})`,
        ),
      )
      .returning({
        monthlyLimit: apiKeys.monthlyLimit,
        rateLimitPerMinute: apiKeys.rateLimitPerMinute,
        requestsUsed: apiKeys.requestsUsed,
        periodStart: apiKeys.periodStart,
        rateWindowStart: apiKeys.rateWindowStart,
        rateWindowCount: apiKeys.rateWindowCount,
      });

    if (updated) {
      return { allowed: true, quota: snapshotFromUpdated(updated, now) };
    }

    const [stored] = await getDb()
      .select({
        revokedAt: apiKeys.revokedAt,
        monthlyLimit: apiKeys.monthlyLimit,
        rateLimitPerMinute: apiKeys.rateLimitPerMinute,
        requestsUsed: apiKeys.requestsUsed,
        periodStart: apiKeys.periodStart,
        rateWindowStart: apiKeys.rateWindowStart,
        rateWindowCount: apiKeys.rateWindowCount,
      })
      .from(apiKeys)
      .where(eq(apiKeys.id, apiKeyId))
      .limit(1);

    if (!stored || stored.revokedAt) {
      return { allowed: false, reason: "key_unavailable", quota: null };
    }

    const quota = snapshotFromStored(stored, now, minuteBucket);

    if (quota.requestsUsed >= quota.monthlyLimit) {
      return { allowed: false, reason: "monthly_quota_exceeded", quota };
    }

    if (quota.rateWindowCount >= quota.rateLimitPerMinute) {
      return { allowed: false, reason: "rate_limit_exceeded", quota };
    }
  }

  return { allowed: false, reason: "key_unavailable", quota: null };
}

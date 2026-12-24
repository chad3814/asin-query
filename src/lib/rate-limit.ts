import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { rateLimits } from "@/lib/db/schema";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  count: number;
  resetAt: Date;
}

interface ConsumeRateLimitOptions {
  key: string;
  limit: number;
  windowMs: number;
  now?: Date;
}

export function webLookupRateLimitKey(userId: string): string {
  return `web-lookup:user:${userId}`;
}

/** A fixed-window counter stored in Postgres for one row per scope. */
export async function consumeRateLimit({
  key,
  limit,
  windowMs,
  now = new Date(),
}: ConsumeRateLimitOptions): Promise<RateLimitResult> {
  if (limit <= 0 || windowMs <= 0) {
    throw new Error("Rate limit and window must be positive.");
  }

  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const [row] = await getDb()
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        windowStart: sql`case when ${rateLimits.windowStart} < ${windowStart} then ${windowStart} else ${rateLimits.windowStart} end`,
        count: sql`case when ${rateLimits.windowStart} < ${windowStart} then 1 else ${rateLimits.count} + 1 end`,
      },
    })
    .returning({
      count: rateLimits.count,
      windowStart: rateLimits.windowStart,
    });

  if (!row) {
    throw new Error("Failed to update the rate limit.");
  }

  return {
    allowed: row.count <= limit,
    limit,
    remaining: Math.max(limit - row.count, 0),
    count: row.count,
    resetAt: new Date(row.windowStart.getTime() + windowMs),
  };
}

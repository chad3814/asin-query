import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { sessions, users } from "@/lib/db/schema";
import type { AuthUser } from "./service";

export const SESSION_COOKIE_NAME = "asin_query_session";
export const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface SessionRecord {
  token: string;
  expiresAt: Date;
}

/** Persists a new session and returns the plaintext token for the cookie. */
export async function createSessionRecord(userId: string): Promise<SessionRecord> {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await getDb().insert(sessions).values({
    userId,
    tokenHash: hashSessionToken(token),
    expiresAt,
  });

  return { token, expiresAt };
}

export async function findSessionUser(token: string): Promise<AuthUser | null> {
  if (!token) {
    return null;
  }

  const [row] = await getDb()
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.tokenHash, hashSessionToken(token)))
    .limit(1);

  if (!row || row.expiresAt.getTime() <= Date.now()) {
    return null;
  }

  return { id: row.id, email: row.email, name: row.name };
}

export async function deleteSessionRecord(token: string): Promise<void> {
  if (!token) {
    return;
  }

  await getDb().delete(sessions).where(eq(sessions.tokenHash, hashSessionToken(token)));
}

function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
    priority: "high" as const,
  };
}

export async function createSession(userId: string): Promise<void> {
  const session = await createSessionRecord(userId);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, session.token, sessionCookieOptions(session.expiresAt));
}

export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return token ? findSessionUser(token) : null;
});

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    await deleteSessionRecord(token);
  }

  cookieStore.delete(SESSION_COOKIE_NAME);
}

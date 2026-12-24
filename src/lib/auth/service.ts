import "server-only";
import { eq } from "drizzle-orm";
import { DatabaseError } from "pg";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import {
  DUMMY_PASSWORD_HASH,
  hashPassword,
  verifyPassword,
} from "./password";

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
}

export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super("An account with that email already exists.");
    this.name = "EmailAlreadyRegisteredError";
  }
}

interface UserWithPassword extends AuthUser {
  passwordHash: string;
}

function toAuthUser(user: UserWithPassword): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
  };
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;

  for (let depth = 0; depth < 4; depth += 1) {
    if (current instanceof DatabaseError) {
      return current.code === "23505";
    }

    if (typeof current !== "object" || current === null) {
      return false;
    }

    if ("code" in current && current.code === "23505") {
      return true;
    }

    if (!("cause" in current)) {
      return false;
    }

    current = current.cause;
  }

  return false;
}

export async function registerUser(input: {
  name: string | null;
  email: string;
  password: string;
}): Promise<AuthUser> {
  const email = input.email.trim().toLowerCase();
  const passwordHash = await hashPassword(input.password);

  try {
    const [user] = await getDb()
      .insert(users)
      .values({
        name: input.name,
        email,
        passwordHash,
      })
      .returning({
        id: users.id,
        email: users.email,
        name: users.name,
        passwordHash: users.passwordHash,
      });

    if (!user) {
      throw new Error("Failed to create the account.");
    }

    return toAuthUser(user);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new EmailAlreadyRegisteredError();
    }
    throw error;
  }
}

export async function authenticateUser(
  emailInput: string,
  password: string,
): Promise<AuthUser | null> {
  const email = emailInput.trim().toLowerCase();
  const [user] = await getDb()
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user) {
    await verifyPassword(password, DUMMY_PASSWORD_HASH);
    return null;
  }

  const passwordMatches = await verifyPassword(password, user.passwordHash);
  return passwordMatches ? toAuthUser(user) : null;
}

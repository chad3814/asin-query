import "server-only";
import { redirect } from "next/navigation";
import type { AuthUser } from "./service";
import { getCurrentUser } from "./session";

export async function requireUser(nextPath?: string): Promise<AuthUser> {
  const user = await getCurrentUser();

  if (!user) {
    redirect(nextPath ? `/sign-in?next=${encodeURIComponent(nextPath)}` : "/sign-in");
  }

  return user;
}

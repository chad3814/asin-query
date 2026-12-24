"use server";

import { redirect } from "next/navigation";
import { parseAsin } from "@/lib/books/asin";
import { getCurrentUser } from "@/lib/auth/session";
import { readFormValue } from "@/lib/forms";
import type { LookupActionState } from "@/lib/lookup/action-state";

export async function lookupAction(
  _previousState: LookupActionState,
  formData: FormData,
): Promise<LookupActionState> {
  const parsed = parseAsin(readFormValue(formData, "asin"));

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const target = `/lookup/${parsed.asin}`;
  const user = await getCurrentUser();

  if (!user) {
    redirect(`/sign-in?next=${encodeURIComponent(target)}`);
  }

  redirect(target);
}

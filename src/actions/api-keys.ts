"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type {
  ApiKeyActionState,
  CreateApiKeyActionState,
} from "@/lib/api-keys/action-state";
import {
  createApiKeyForUser,
  revokeApiKeyForUser,
} from "@/lib/api-keys/service";
import { getCurrentUser } from "@/lib/auth/session";
import { readFormString } from "@/lib/forms";

const apiKeyIdSchema = z.uuid();

export async function createApiKeyAction(
  _previousState: CreateApiKeyActionState,
  formData: FormData,
): Promise<CreateApiKeyActionState> {
  const user = await getCurrentUser();

  if (!user) {
    return { error: "Your session has expired. Sign in again.", created: null };
  }

  const outcome = await createApiKeyForUser(user.id, readFormString(formData, "name"));

  if (!outcome.ok) {
    return {
      error:
        outcome.reason === "too_many_keys"
          ? "You already have the maximum number of active API keys. Revoke one before creating another."
          : "Give the key a name between 1 and 60 characters.",
      created: null,
    };
  }

  revalidatePath("/dashboard");

  return {
    error: null,
    created: {
      token: outcome.token,
      name: outcome.apiKey.name,
      prefix: outcome.apiKey.keyPrefix,
    },
  };
}

export async function revokeApiKeyAction(apiKeyId: string): Promise<ApiKeyActionState> {
  const user = await getCurrentUser();

  if (!user) {
    return { error: "Your session has expired. Sign in again." };
  }

  if (!apiKeyIdSchema.safeParse(apiKeyId).success) {
    return { error: "That API key id is not valid." };
  }

  const revoked = await revokeApiKeyForUser(user.id, apiKeyId);

  if (!revoked) {
    return { error: "That API key was not found or has already been revoked." };
  }

  revalidatePath("/dashboard");
  return { error: null };
}

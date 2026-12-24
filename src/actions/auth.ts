"use server";

import { redirect } from "next/navigation";
import type { AuthActionState } from "@/lib/auth/action-state";
import { firstSchemaError, signInSchema, signUpSchema } from "@/lib/auth/schemas";
import {
  EmailAlreadyRegisteredError,
  authenticateUser,
  registerUser,
} from "@/lib/auth/service";
import { createSession, destroySession } from "@/lib/auth/session";
import { readFormString, readFormValue } from "@/lib/forms";
import { safeNextPath } from "@/lib/navigation";

export async function signUpAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = signUpSchema.safeParse({
    name: readFormString(formData, "name"),
    email: readFormString(formData, "email"),
    password: readFormString(formData, "password"),
    confirmPassword: readFormString(formData, "confirmPassword"),
  });

  if (!parsed.success) {
    return { error: firstSchemaError(parsed.error) };
  }

  let userId: string;

  try {
    const user = await registerUser({
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
    });
    userId = user.id;
  } catch (error) {
    if (error instanceof EmailAlreadyRegisteredError) {
      return { error: error.message };
    }
    throw error;
  }

  await createSession(userId);
  redirect("/dashboard");
}

export async function signInAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const nextPath = safeNextPath(readFormValue(formData, "next"));
  const parsed = signInSchema.safeParse({
    email: readFormString(formData, "email"),
    password: readFormString(formData, "password"),
  });

  if (!parsed.success) {
    return { error: firstSchemaError(parsed.error) };
  }

  const user = await authenticateUser(parsed.data.email, parsed.data.password);

  if (!user) {
    return { error: "The email or password is incorrect." };
  }

  await createSession(user.id);
  redirect(nextPath);
}

export async function signOutAction(): Promise<void> {
  await destroySession();
  redirect("/");
}

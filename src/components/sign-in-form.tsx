"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signInAction } from "@/actions/auth";
import { INITIAL_AUTH_ACTION_STATE } from "@/lib/auth/action-state";

interface SignInFormProps {
  nextPath: string;
}

export function SignInForm({ nextPath }: SignInFormProps) {
  const [state, formAction, pending] = useActionState(
    signInAction,
    INITIAL_AUTH_ACTION_STATE,
  );

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="next" value={nextPath} />

      {state.error ? (
        <p
          role="alert"
          className="rounded-xl border border-accent/20 bg-accent/8 px-4 py-3 text-sm font-medium text-accent-dark"
        >
          {state.error}
        </p>
      ) : null}

      <div>
        <label htmlFor="sign-in-email" className="field-label">
          Email
        </label>
        <input
          id="sign-in-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          className="text-input"
        />
      </div>

      <div>
        <label htmlFor="sign-in-password" className="field-label">
          Password
        </label>
        <input
          id="sign-in-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="text-input"
        />
      </div>

      <button type="submit" disabled={pending} className="button-primary w-full">
        {pending ? "Signing in…" : "Sign in"}
      </button>

      <p className="text-center text-sm text-muted">
        New to ASIN Query?{" "}
        <Link href="/sign-up" className="link-quiet">
          Create an account
        </Link>
      </p>
    </form>
  );
}

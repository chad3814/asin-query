"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signUpAction } from "@/actions/auth";
import { INITIAL_AUTH_ACTION_STATE } from "@/lib/auth/action-state";

export function SignUpForm() {
  const [state, formAction, pending] = useActionState(
    signUpAction,
    INITIAL_AUTH_ACTION_STATE,
  );

  return (
    <form action={formAction} className="space-y-5">
      {state.error ? (
        <p
          role="alert"
          className="rounded-xl border border-accent/20 bg-accent/8 px-4 py-3 text-sm font-medium text-accent-dark"
        >
          {state.error}
        </p>
      ) : null}

      <div>
        <label htmlFor="sign-up-name" className="field-label">
          Name <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          id="sign-up-name"
          name="name"
          type="text"
          autoComplete="name"
          maxLength={80}
          placeholder="Travis Reader"
          className="text-input"
        />
      </div>

      <div>
        <label htmlFor="sign-up-email" className="field-label">
          Email
        </label>
        <input
          id="sign-up-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          className="text-input"
        />
      </div>

      <div>
        <label htmlFor="sign-up-password" className="field-label">
          Password
        </label>
        <input
          id="sign-up-password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          required
          className="text-input"
          aria-describedby="sign-up-password-hint"
        />
        <p id="sign-up-password-hint" className="mt-2 text-xs text-muted">
          Use at least 10 characters.
        </p>
      </div>

      <div>
        <label htmlFor="sign-up-confirm-password" className="field-label">
          Confirm password
        </label>
        <input
          id="sign-up-confirm-password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          className="text-input"
        />
      </div>

      <button type="submit" disabled={pending} className="button-primary w-full">
        {pending ? "Creating account…" : "Create account"}
      </button>

      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/sign-in" className="link-quiet">
          Sign in
        </Link>
      </p>
    </form>
  );
}

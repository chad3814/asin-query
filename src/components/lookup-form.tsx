"use client";

import { useActionState, useId } from "react";
import { lookupAction } from "@/actions/lookup";
import { INITIAL_LOOKUP_ACTION_STATE } from "@/lib/lookup/action-state";

interface LookupFormProps {
  compact?: boolean;
  stacked?: boolean;
  initialAsin?: string;
}

export function LookupForm({
  compact = false,
  stacked = false,
  initialAsin = "",
}: LookupFormProps) {
  const [state, formAction, pending] = useActionState(
    lookupAction,
    INITIAL_LOOKUP_ACTION_STATE,
  );
  const inputId = useId();
  const errorId = useId();

  return (
    <form action={formAction} className="w-full" noValidate>
      <div
        className={`flex flex-col ${
          stacked ? "gap-2" : compact ? "gap-2 sm:flex-row" : "gap-3 sm:flex-row"
        }`}
      >
        <div className="min-w-0 flex-1">
          <label htmlFor={inputId} className="sr-only">
            ASIN
          </label>
          <input
            id={inputId}
            name="asin"
            type="text"
            defaultValue={initialAsin}
            placeholder="Enter a 10-character ASIN"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={state.error ? "true" : undefined}
            aria-describedby={state.error ? errorId : undefined}
            className={`text-input font-mono uppercase tracking-[0.08em] ${
              compact ? "py-2.5 text-sm" : "py-3.5"
            }`}
          />
        </div>
        <button
          type="submit"
          disabled={pending}
          className={`button-primary shrink-0 ${
            stacked ? "w-full py-2.5" : compact ? "py-2.5" : "sm:self-stretch"
          }`}
        >
          {pending ? "Looking up…" : compact ? "Look up" : "Look up ASIN"}
        </button>
      </div>
      {state.error ? (
        <p
          id={errorId}
          role="alert"
          className="mt-3 rounded-xl border border-accent/20 bg-accent/8 px-4 py-2.5 text-sm font-medium text-accent-dark"
        >
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

"use client";

import { useActionState, useState } from "react";
import { createApiKeyAction } from "@/actions/api-keys";
import { INITIAL_CREATE_API_KEY_STATE } from "@/lib/api-keys/action-state";

export function CreateApiKeyForm() {
  const [state, formAction, pending] = useActionState(
    createApiKeyAction,
    INITIAL_CREATE_API_KEY_STATE,
  );
  const [copied, setCopied] = useState(false);

  async function copyKey(token: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div>
      <form action={formAction} className="flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <label htmlFor="api-key-name" className="sr-only">
            API key name
          </label>
          <input
            id="api-key-name"
            name="name"
            type="text"
            required
            maxLength={60}
            autoComplete="off"
            placeholder="e.g. Backend sync job"
            className="text-input"
          />
        </div>
        <button type="submit" disabled={pending} className="button-primary shrink-0">
          {pending ? "Creating…" : "Create API key"}
        </button>
      </form>

      {state.error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-accent/20 bg-accent/8 px-4 py-3 text-sm font-medium text-accent-dark"
        >
          {state.error}
        </p>
      ) : null}

      {state.created ? (
        <div className="mt-5 rounded-2xl border border-gold/50 bg-[#fff8e8] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-ink">
              “{state.created.name}” was created
            </p>
            <span className="rounded-full bg-gold/25 px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.12em] text-[#72520f]">
              Shown once
            </span>
          </div>
          <p className="mt-2 text-sm text-muted">
            Copy this key now. For security, ASIN Query does not store the full key and
            cannot show it again.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-stretch">
            <code className="min-w-0 flex-1 break-all rounded-xl border border-line bg-white px-3.5 py-3 font-mono text-xs leading-relaxed text-ink">
              {state.created.token}
            </code>
            <button
              type="button"
              onClick={() => void copyKey(state.created?.token ?? "")}
              className="button-secondary shrink-0 px-4 py-2.5 text-xs"
            >
              {copied ? "Copied" : "Copy key"}
            </button>
          </div>
          <p className="sr-only" aria-live="polite">
            {copied ? "API key copied to clipboard." : ""}
          </p>
        </div>
      ) : null}
    </div>
  );
}

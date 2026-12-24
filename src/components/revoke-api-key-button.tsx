"use client";

import { useState, useTransition } from "react";
import { revokeApiKeyAction } from "@/actions/api-keys";

interface RevokeApiKeyButtonProps {
  apiKeyId: string;
  keyName: string;
}

export function RevokeApiKeyButton({ apiKeyId, keyName }: RevokeApiKeyButtonProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function revoke(): void {
    if (
      !window.confirm(
        `Revoke the API key “${keyName}”? Requests using it will fail immediately.`,
      )
    ) {
      return;
    }

    setError(null);
    startTransition(async () => {
      const result = await revokeApiKeyAction(apiKeyId);
      setError(result.error);
    });
  }

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <button
        type="button"
        onClick={revoke}
        disabled={pending}
        className="rounded-full border border-line px-3 py-1.5 text-xs font-bold text-muted transition hover:border-accent/35 hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Revoking…" : "Revoke"}
      </button>
      {error ? (
        <p role="alert" className="max-w-56 text-right text-xs font-medium text-accent">
          {error}
        </p>
      ) : null}
    </div>
  );
}

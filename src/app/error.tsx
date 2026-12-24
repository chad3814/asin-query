"use client";

import Link from "next/link";
import { useEffect } from "react";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error("Page error", error);
  }, [error]);

  return (
    <div className="site-container flex min-h-[55vh] items-center justify-center py-16">
      <div className="card max-w-lg p-8 text-center sm:p-10">
        <p className="eyebrow">Something went wrong</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight">
          We hit a snag while loading that page.
        </h1>
        <p className="mt-4 text-sm leading-6 text-muted">
          The database or book source may be temporarily unavailable. Try again in
          a moment. If the problem keeps happening, check the server logs for the
          request error.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={reset} className="button-primary">
            Try again
          </button>
          <Link href="/" className="button-secondary">
            Back home
          </Link>
        </div>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { CreateApiKeyForm } from "@/components/create-api-key-form";
import { LookupForm } from "@/components/lookup-form";
import { RevokeApiKeyButton } from "@/components/revoke-api-key-button";
import {
  API_KEY_MONTHLY_LIMIT,
  API_KEY_RATE_LIMIT_PER_MINUTE,
  MAX_ACTIVE_API_KEYS,
} from "@/lib/limits";
import { getEffectiveMonthlyUsage, getNextMonthStart } from "@/lib/api-keys/usage";
import { listApiKeysForUser } from "@/lib/api-keys/service";
import { formatCalendarDate, formatDateTime, formatNumber } from "@/lib/books/format";
import { requireUser } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  const user = await requireUser("/dashboard");
  const keys = await listApiKeysForUser(user.id);
  const now = new Date();
  const activeKeys = keys.filter((key) => !key.revokedAt);
  const revokedKeys = keys.filter((key) => key.revokedAt);
  const requestsThisMonth = activeKeys.reduce(
    (total, key) => total + getEffectiveMonthlyUsage(key, now),
    0,
  );
  const monthlyCapacity = activeKeys.reduce((total, key) => total + key.monthlyLimit, 0);
  const sortedKeys = [...activeKeys, ...revokedKeys];
  const quotaReset = formatCalendarDate(getNextMonthStart(now));

  return (
    <div className="site-container py-10 sm:py-14">
      <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Account dashboard</p>
          <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            API keys &amp; usage
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
            Signed in as <span className="font-semibold text-ink">{user.email}</span>.
            Keys are shown in full once, at creation. Store them in your secret
            manager.
          </p>
        </div>
        <Link href="/docs" className="button-secondary shrink-0">
          API documentation
        </Link>
      </div>

      <section className="mt-9 grid gap-4 sm:grid-cols-3" aria-label="Usage summary">
        <div className="card p-5">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-muted">
            Active keys
          </p>
          <p className="mt-2 font-display text-4xl font-semibold">
            {activeKeys.length}
            <span className="text-2xl text-muted/60"> / {MAX_ACTIVE_API_KEYS}</span>
          </p>
          <p className="mt-1.5 text-xs text-muted">Maximum of {MAX_ACTIVE_API_KEYS} at a time.</p>
        </div>
        <div className="card p-5">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-muted">
            Requests this month
          </p>
          <p className="mt-2 font-display text-4xl font-semibold">
            {formatNumber(requestsThisMonth)}
            <span className="text-2xl text-muted/60">
              {" "}
              / {monthlyCapacity > 0 ? formatNumber(monthlyCapacity) : "—"}
            </span>
          </p>
          <p className="mt-1.5 text-xs text-muted">
            {activeKeys.length > 0
              ? `Resets ${quotaReset}.`
              : "Create a key to start tracking usage."}
          </p>
        </div>
        <div className="card p-5">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-muted">
            Per-key limits
          </p>
          <p className="mt-2 font-display text-4xl font-semibold">
            {API_KEY_RATE_LIMIT_PER_MINUTE}
            <span className="text-2xl text-muted/60"> / min</span>
          </p>
          <p className="mt-1.5 text-xs text-muted">
            {formatNumber(API_KEY_MONTHLY_LIMIT)} requests each month.
          </p>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="card p-6">
          <p className="eyebrow">Server-to-server</p>
          <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight">
            Create an API key
          </h2>
          <p className="mb-5 mt-2 text-sm leading-6 text-muted">
            Give the key a label that describes where it will be used. It receives
            the default quota for your account.
          </p>
          <CreateApiKeyForm />
        </section>

        <section className="card flex flex-col p-6">
          <p className="eyebrow">Web lookup</p>
          <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight">
            Find an edition
          </h2>
          <p className="mb-5 mt-2 text-sm leading-6 text-muted">
            Enter an ASIN to read the cached edition record and its format-specific
            fields.
          </p>
          <LookupForm compact stacked />
          <p className="mt-4 text-xs leading-5 text-muted">
            Web lookups are rate-limited separately from API keys. See the{" "}
            <Link href="/docs" className="link-quiet">
              API docs
            </Link>{" "}
            for the request and response schema.
          </p>
        </section>
      </div>

      <section className="card mt-6 overflow-hidden">
        <div className="flex flex-col justify-between gap-2 border-b border-line/80 px-6 py-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight">Your keys</h2>
            <p className="mt-1 text-sm text-muted">
              Revoking a key takes effect immediately.
            </p>
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
            {keys.length} total
          </p>
        </div>

        {sortedKeys.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-moss-soft text-moss">
              <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6" aria-hidden="true">
                <path
                  d="M8.5 11.5a3.5 3.5 0 1 1 5.9 2.6L17 16.6V19h-2.4l-2.4-2.4a3.5 3.5 0 0 1-3.7-5.1Z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="10" cy="11.5" r="1" fill="currentColor" />
              </svg>
            </div>
            <h3 className="mt-4 font-display text-2xl font-semibold">No API keys yet</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted">
              Create your first key above. You will see the full key once and can
              then use it with the Authorization header.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line/80">
            {sortedKeys.map((key) => {
              const isRevoked = Boolean(key.revokedAt);
              const used = isRevoked ? 0 : getEffectiveMonthlyUsage(key, now);
              const percent = Math.min(
                100,
                Math.round((used / Math.max(key.monthlyLimit, 1)) * 100),
              );
              const lastUsed = key.lastUsedAt ? formatDateTime(key.lastUsedAt) : "Never used";

              return (
                <li key={key.id} className="px-6 py-5">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="truncate font-semibold text-ink">{key.name}</h3>
                        {isRevoked ? (
                          <span className="rounded-full bg-paper px-2.5 py-1 text-[0.62rem] font-bold uppercase tracking-[0.1em] text-muted">
                            Revoked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-moss-soft px-2.5 py-1 text-[0.62rem] font-bold uppercase tracking-[0.1em] text-moss">
                            <span className="h-1.5 w-1.5 rounded-full bg-moss" />
                            Active
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                        <code className="rounded-md bg-paper px-2 py-1 font-mono text-[0.7rem] text-ink">
                          {key.keyPrefix}…
                        </code>
                        <span>Created {formatCalendarDate(key.createdAt)}</span>
                        <span>
                          {isRevoked
                            ? `Revoked ${formatCalendarDate(key.revokedAt) ?? ""}`
                            : key.lastUsedAt
                              ? `Last used ${lastUsed}`
                              : "Never used"}
                        </span>
                      </div>
                    </div>

                    {!isRevoked ? (
                      <RevokeApiKeyButton apiKeyId={key.id} keyName={key.name} />
                    ) : null}
                  </div>

                  {!isRevoked ? (
                    <div className="mt-4 max-w-2xl">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-ink">
                          {formatNumber(used)} of {formatNumber(key.monthlyLimit)} requests this month
                        </span>
                        <span className="font-medium text-muted">
                          {key.rateLimitPerMinute} requests / minute
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-paper">
                        <div
                          className="h-full rounded-full bg-accent transition-[width]"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

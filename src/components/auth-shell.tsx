import type { ReactNode } from "react";

interface AuthShellProps {
  eyebrow: string;
  title: ReactNode;
  description: string;
  cardTitle: string;
  cardDescription: string;
  children: ReactNode;
}

const points = [
  "Look up any edition by its 10-character ASIN.",
  "Create API keys for server-to-server requests.",
  "Track monthly quotas and per-minute limits.",
];

export function AuthShell({
  eyebrow,
  title,
  description,
  cardTitle,
  cardDescription,
  children,
}: AuthShellProps) {
  return (
    <section className="site-container py-12 sm:py-16 lg:py-20">
      <div className="grid items-center gap-12 lg:grid-cols-[1.02fr_0.98fr]">
        <div className="max-w-xl">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.02] tracking-tight sm:text-5xl">
            {title}
          </h1>
          <p className="mt-6 text-lg leading-8 text-muted">{description}</p>

          <ul className="mt-8 space-y-3">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-3 text-sm font-medium text-ink">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-moss-soft text-moss">
                  <svg viewBox="0 0 16 16" fill="none" className="h-3 w-3" aria-hidden="true">
                    <path
                      d="m3.5 8.3 2.8 2.8 6.2-6.2"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                {point}
              </li>
            ))}
          </ul>

          <div className="mt-10 hidden max-w-md rounded-2xl border border-line/80 bg-surface/60 p-5 sm:block">
            <p className="font-display text-xl italic leading-relaxed text-ink/85">
              “A paperback and an audiobook are not the same record. Treating them
              that way is how metadata gets messy.”
            </p>
            <p className="mt-3 text-xs font-bold uppercase tracking-[0.14em] text-muted">
              The ASIN Query model
            </p>
          </div>
        </div>

        <div className="card w-full p-6 sm:p-8 lg:p-9">
          <h2 className="font-display text-3xl font-semibold tracking-tight">{cardTitle}</h2>
          <p className="mb-7 mt-2 text-sm leading-6 text-muted">{cardDescription}</p>
          {children}
        </div>
      </div>
    </section>
  );
}

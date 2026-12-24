import Link from "next/link";
import { LogoMark } from "./logo-mark";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-line/70 bg-surface/50">
      <div className="site-container flex flex-col gap-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <LogoMark className="h-8 w-8" />
          <div>
            <p className="font-display text-lg font-semibold">ASIN Query</p>
            <p className="text-xs text-muted">
              Edition data cached in Neon Postgres. Sourced from Amazon product pages.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-5 text-xs font-semibold text-muted">
          <Link href="/docs" className="transition hover:text-accent">
            API docs
          </Link>
          <Link href="/dashboard" className="transition hover:text-accent">
            Dashboard
          </Link>
          <span>© {new Date().getFullYear()}</span>
        </div>
      </div>
    </footer>
  );
}

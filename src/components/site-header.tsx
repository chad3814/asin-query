import Link from "next/link";
import { signOutAction } from "@/actions/auth";
import { getCurrentUser } from "@/lib/auth/session";
import { LogoMark } from "./logo-mark";

export async function SiteHeader() {
  const user = await getCurrentUser();

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/85 backdrop-blur-xl">
      <div className="site-container flex h-[4.5rem] items-center justify-between gap-4">
        <Link href="/" className="group flex items-center gap-3">
          <LogoMark />
          <span className="hidden flex-col leading-none sm:flex">
            <span className="font-display text-xl font-semibold tracking-tight text-ink">
              ASIN Query
            </span>
            <span className="mt-1 hidden text-[0.62rem] font-semibold uppercase tracking-[0.18em] text-muted sm:block">
              Edition metadata, indexed
            </span>
          </span>
        </Link>

        <nav className="flex items-center gap-1 text-sm font-semibold text-ink sm:gap-3" aria-label="Main navigation">
          <Link
            href="/docs"
            className="rounded-full px-3 py-2 text-muted transition hover:bg-white/60 hover:text-ink"
          >
            API docs
          </Link>
          {user ? (
            <>
              <Link
                href="/dashboard"
                className="rounded-full px-3 py-2 text-muted transition hover:bg-white/60 hover:text-ink"
              >
                Dashboard
              </Link>
              <span
                className="hidden max-w-48 truncate text-xs font-medium text-muted lg:inline"
                title={user.email}
              >
                {user.name ?? user.email}
              </span>
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-bold text-ink transition hover:border-accent/30 hover:text-accent"
                >
                  Sign out
                </button>
              </form>
            </>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="rounded-full px-3 py-2 text-muted transition hover:bg-white/60 hover:text-ink"
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className="rounded-full bg-ink px-4 py-2.5 text-xs font-bold text-paper transition hover:bg-moss"
              >
                Create account
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

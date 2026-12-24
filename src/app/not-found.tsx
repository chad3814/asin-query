import Link from "next/link";

export default function NotFound() {
  return (
    <div className="site-container flex min-h-[55vh] items-center justify-center py-16">
      <div className="card max-w-lg p-8 text-center sm:p-10">
        <p className="font-mono text-sm font-bold text-gold">404</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight">
          That page is off the shelf.
        </h1>
        <p className="mt-4 text-sm leading-6 text-muted">
          The address may be wrong, or the edition may not exist. ASIN Query only
          has pages for the home screen, authentication, the dashboard, API docs,
          and individual ASIN lookups.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/" className="button-primary">
            Back home
          </Link>
          <Link href="/dashboard" className="button-secondary">
            Go to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

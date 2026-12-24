export default function LookupLoading() {
  return (
    <div className="site-container py-10 sm:py-14">
      <div className="mb-8 h-10 w-48 animate-pulse rounded-xl bg-line/50" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)] lg:gap-14">
        <div>
          <div className="mx-auto aspect-[2/3] w-full max-w-[300px] animate-pulse rounded-2xl bg-line/50" />
          <div className="mx-auto mt-6 h-11 w-full max-w-[300px] animate-pulse rounded-full bg-line/50" />
        </div>
        <div>
          <div className="h-7 w-32 animate-pulse rounded-full bg-line/50" />
          <div className="mt-5 h-14 w-3/4 animate-pulse rounded-xl bg-line/50" />
          <div className="mt-6 h-5 w-1/2 animate-pulse rounded bg-line/40" />
          <div className="mt-10 space-y-3">
            <div className="h-4 w-full animate-pulse rounded bg-line/40" />
            <div className="h-4 w-full animate-pulse rounded bg-line/40" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-line/40" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-line/40" />
          </div>
          <div className="mt-10 grid gap-x-10 sm:grid-cols-2">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="h-10 animate-pulse border-b border-line/60" />
            ))}
          </div>
        </div>
      </div>
      <p className="mt-8 text-center text-sm text-muted">
        Fetching the edition record — a first lookup can take a few seconds…
      </p>
    </div>
  );
}

export default function AppGroupLoading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading workspace">
      <header className="space-y-2.5">
        <div className="skeleton-shimmer h-9 w-56 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-80 rounded" />
      </header>

      <section className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={`app-kpi-sk-${idx}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-3"
          >
            <div className="skeleton-shimmer h-3.5 w-28 rounded" />
            <div className="skeleton-shimmer h-9 w-20 rounded" />
          </div>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, idx) => (
          <div
            key={`app-panel-sk-${idx}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-4"
          >
            <div className="space-y-2">
              <div className="skeleton-shimmer h-5 w-44 rounded" />
              <div className="skeleton-shimmer h-3.5 w-60 rounded" />
            </div>
            <div className="space-y-3 pt-1">
              {Array.from({ length: 3 }).map((__, rowIdx) => (
                <div
                  key={`app-row-sk-${idx}-${rowIdx}`}
                  className="skeleton-shimmer h-14 w-full rounded-xl"
                />
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

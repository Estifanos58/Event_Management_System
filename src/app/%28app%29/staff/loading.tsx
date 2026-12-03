export default function StaffLoading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading staff operations">
      <header className="space-y-2.5">
        <div className="skeleton-shimmer h-9 w-72 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-80 rounded" />
      </header>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={`staff-kpi-sk-${idx}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-3"
          >
            <div className="skeleton-shimmer h-3.5 w-28 rounded" />
            <div className="skeleton-shimmer h-10 w-16 rounded" />
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-5">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-6 w-52 rounded" />
          <div className="skeleton-shimmer h-4 w-80 rounded" />
        </div>

        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={`staff-event-sk-${idx}`}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-4"
            >
              <div className="space-y-2">
                <div className="skeleton-shimmer h-4 w-56 rounded" />
                <div className="skeleton-shimmer h-3 w-48 rounded" />
                <div className="skeleton-shimmer h-3 w-32 rounded" />
              </div>
              <div className="skeleton-shimmer h-9 w-32 rounded-xl" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

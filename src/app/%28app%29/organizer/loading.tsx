export default function OrganizerLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading organizer workspace">
      <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-5">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-7 w-56 rounded-lg" />
          <div className="skeleton-shimmer h-4 w-80 rounded" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={`org-kpi-sk-${idx}`}
              className="rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-4 space-y-2.5"
            >
              <div className="skeleton-shimmer h-3 w-28 rounded" />
              <div className="skeleton-shimmer h-8 w-20 rounded" />
              <div className="skeleton-shimmer h-3 w-24 rounded" />
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        {Array.from({ length: 2 }).map((_, idx) => (
          <div
            key={`org-chart-sk-${idx}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-4"
          >
            <div className="space-y-2">
              <div className="skeleton-shimmer h-5 w-48 rounded" />
              <div className="skeleton-shimmer h-3.5 w-64 rounded" />
            </div>
            <div className="skeleton-shimmer h-56 w-full rounded-xl" />
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="skeleton-shimmer h-5 w-40 rounded" />
          <div className="skeleton-shimmer h-9 w-28 rounded-lg" />
        </div>

        <div className="divide-y divide-[#E4E4DE]">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={`org-row-sk-${idx}`}
              className="flex flex-wrap items-center justify-between gap-4 py-4"
            >
              <div className="space-y-2">
                <div className="skeleton-shimmer h-4 w-56 rounded" />
                <div className="skeleton-shimmer h-3 w-40 rounded" />
              </div>
              <div className="flex items-center gap-3">
                <div className="skeleton-shimmer h-4 w-20 rounded" />
                <div className="skeleton-shimmer h-8 w-24 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function AdminLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading admin dashboard">
      <div className="space-y-2">
        <div className="skeleton-shimmer h-8 w-64 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-96 max-w-full rounded" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={`admin-kpi-sk-${idx}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-5 space-y-3"
          >
            <div className="skeleton-shimmer h-3 w-24 rounded" />
            <div className="skeleton-shimmer h-9 w-20 rounded" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-4">
          <div className="skeleton-shimmer h-5 w-44 rounded" />
          <div className="skeleton-shimmer h-56 w-full rounded-xl" />
        </div>
        <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-4">
          <div className="skeleton-shimmer h-5 w-44 rounded" />
          <div className="skeleton-shimmer h-56 w-full rounded-xl" />
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-3">
        <div className="skeleton-shimmer h-5 w-48 rounded" />
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={`admin-row-sk-${idx}`} className="skeleton-shimmer h-12 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

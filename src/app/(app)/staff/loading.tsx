export default function StaffLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading staff operations">
      <div className="space-y-2">
        <div className="skeleton-shimmer h-8 w-64 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-96 max-w-full rounded" />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={`staff-kpi-sk-${idx}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-5 space-y-3"
          >
            <div className="skeleton-shimmer h-3 w-28 rounded" />
            <div className="skeleton-shimmer h-9 w-16 rounded" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-3">
        <div className="skeleton-shimmer h-5 w-44 rounded" />
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={`staff-gate-sk-${idx}`} className="skeleton-shimmer h-20 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

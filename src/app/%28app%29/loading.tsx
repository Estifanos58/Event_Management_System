export default function AppGroupLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite" aria-label="Loading workspace">
      <div className="border-b border-[#E4E4DE] pb-5 space-y-2">
        <div className="skeleton-shimmer h-3 w-32 rounded" />
        <div className="skeleton-shimmer h-8 w-56 rounded" />
        <div className="skeleton-shimmer h-4 w-80 max-w-full rounded" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={`kpi-skeleton-${index}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-5 space-y-3"
          >
            <div className="skeleton-shimmer h-3.5 w-24 rounded" />
            <div className="skeleton-shimmer h-8 w-20 rounded" />
            <div className="skeleton-shimmer h-3 w-32 rounded" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {Array.from({ length: 2 }).map((_, index) => (
          <div
            key={`panel-skeleton-${index}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-5 space-y-4"
          >
            <div className="skeleton-shimmer h-4 w-40 rounded" />
            <div className="space-y-2.5">
              <div className="skeleton-shimmer h-10 w-full rounded-xl" />
              <div className="skeleton-shimmer h-10 w-full rounded-xl" />
              <div className="skeleton-shimmer h-10 w-3/4 rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

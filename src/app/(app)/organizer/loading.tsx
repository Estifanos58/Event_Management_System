export default function OrganizerLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading organizer dashboard">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-8 w-64 rounded-lg" />
          <div className="skeleton-shimmer h-4 w-80 max-w-full rounded" />
        </div>
        <div className="skeleton-shimmer h-10 w-36 rounded-xl" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={`org-kpi-sk-${idx}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-5 space-y-3"
          >
            <div className="skeleton-shimmer h-3 w-24 rounded" />
            <div className="skeleton-shimmer h-8 w-20 rounded" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-4">
        <div className="skeleton-shimmer h-5 w-48 rounded" />
        <div className="skeleton-shimmer h-64 w-full rounded-xl" />
      </div>

      <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-3">
        <div className="skeleton-shimmer h-5 w-40 rounded" />
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={`org-ev-sk-${idx}`} className="skeleton-shimmer h-16 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

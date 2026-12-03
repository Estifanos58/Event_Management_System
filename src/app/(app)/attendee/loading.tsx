export default function AttendeeLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading attendee dashboard">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-8 w-56 rounded-lg" />
          <div className="skeleton-shimmer h-4 w-80 max-w-full rounded" />
        </div>
        <div className="skeleton-shimmer h-10 w-40 rounded-xl" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={`att-kpi-sk-${idx}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-5 space-y-3"
          >
            <div className="skeleton-shimmer h-3 w-28 rounded" />
            <div className="skeleton-shimmer h-8 w-16 rounded" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_0.9fr]">
        <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-4">
          <div className="skeleton-shimmer h-5 w-44 rounded" />
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={`att-ticket-sk-${idx}`} className="skeleton-shimmer h-20 w-full rounded-xl" />
          ))}
        </div>
        <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-4">
          <div className="skeleton-shimmer h-5 w-40 rounded" />
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={`att-notif-sk-${idx}`} className="skeleton-shimmer h-16 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

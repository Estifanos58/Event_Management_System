import { EventCardSkeleton } from "@/components/public/skeleton-blocks";

export default function AttendeeLoading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading attendee dashboard">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2.5">
          <div className="skeleton-shimmer h-9 w-52 rounded-lg" />
          <div className="skeleton-shimmer h-4 w-72 rounded" />
        </div>
        <div className="skeleton-shimmer h-11 w-44 rounded-xl" />
      </header>

      <section className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={`attendee-kpi-sk-${idx}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-3"
          >
            <div className="skeleton-shimmer h-3.5 w-32 rounded" />
            <div className="skeleton-shimmer h-10 w-16 rounded" />
          </div>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-4">
          <div className="space-y-2">
            <div className="skeleton-shimmer h-5 w-48 rounded" />
            <div className="skeleton-shimmer h-3.5 w-56 rounded" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={`upcoming-sk-${idx}`}
                className="flex items-center justify-between rounded-xl border border-[#E4E4DE] p-4"
              >
                <div className="space-y-2">
                  <div className="skeleton-shimmer h-4 w-44 rounded" />
                  <div className="skeleton-shimmer h-3 w-32 rounded" />
                </div>
                <div className="skeleton-shimmer h-8 w-20 rounded-lg" />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-4">
          <div className="space-y-2">
            <div className="skeleton-shimmer h-5 w-44 rounded" />
            <div className="skeleton-shimmer h-3.5 w-52 rounded" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={`notif-sk-${idx}`}
                className="rounded-xl border border-[#E4E4DE] p-4 space-y-2"
              >
                <div className="skeleton-shimmer h-4 w-48 rounded" />
                <div className="skeleton-shimmer h-3 w-full rounded" />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="skeleton-shimmer h-6 w-52 rounded" />
        <div className="grid gap-6 md:grid-cols-2">
          <EventCardSkeleton />
          <EventCardSkeleton />
        </div>
      </section>
    </div>
  );
}

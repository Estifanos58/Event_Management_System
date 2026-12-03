import { EventCardSkeleton } from "@/components/public/skeleton-blocks";

export default function DiscoverLoading() {
  return (
    <div
      className="space-y-8"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading event directory"
    >
      <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8">
        <div className="grid gap-6 lg:grid-cols-[1.08fr_0.92fr] lg:items-end">
          <div className="space-y-3">
            <div className="skeleton-shimmer h-3.5 w-28 rounded" />
            <div className="skeleton-shimmer h-9 w-72 rounded-lg sm:h-10 sm:w-80" />
            <div className="space-y-2 pt-1">
              <div className="skeleton-shimmer h-3.5 w-full max-w-lg rounded" />
              <div className="skeleton-shimmer h-3.5 w-3/4 max-w-md rounded" />
            </div>
          </div>

          <div className="grid gap-2.5 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-2 sm:grid-cols-[1fr_auto_auto]">
            <div className="skeleton-shimmer h-10 rounded-lg" />
            <div className="skeleton-shimmer h-10 w-full rounded-lg sm:w-32" />
            <div className="skeleton-shimmer h-10 w-full rounded-lg sm:w-20" />
          </div>
        </div>

        <div className="mt-7 flex items-center gap-2 overflow-hidden border-b border-[#E4E4DE] pb-2">
          {["w-24", "w-16", "w-18", "w-20", "w-22", "w-16", "w-18", "w-16"].map((wClass, idx) => (
            <div
              key={`cat-sk-${idx}`}
              className={`skeleton-shimmer h-9 shrink-0 rounded-lg ${wClass}`}
            />
          ))}
        </div>
      </section>

      <section className="grid gap-8 xl:grid-cols-[296px_1fr]">
        <aside className="rounded-2xl border border-[#E4E4DE] bg-white">
          <div className="flex items-center justify-between border-b border-[#E4E4DE] px-5 py-4">
            <div className="skeleton-shimmer h-4 w-32 rounded" />
            <div className="skeleton-shimmer h-7 w-16 rounded-md xl:hidden" />
          </div>

          <div className="hidden space-y-4 p-5 xl:block">
            <div className="space-y-2">
              <div className="skeleton-shimmer h-3 w-16 rounded" />
              <div className="skeleton-shimmer h-10 w-full rounded-lg" />
            </div>
            <div className="space-y-2">
              <div className="skeleton-shimmer h-3 w-16 rounded" />
              <div className="skeleton-shimmer h-10 w-full rounded-lg" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-2">
                <div className="skeleton-shimmer h-3 w-14 rounded" />
                <div className="skeleton-shimmer h-10 w-full rounded-lg" />
              </div>
              <div className="space-y-2">
                <div className="skeleton-shimmer h-3 w-16 rounded" />
                <div className="skeleton-shimmer h-10 w-full rounded-lg" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="skeleton-shimmer h-14 w-full rounded-lg" />
              <div className="skeleton-shimmer h-14 w-full rounded-lg" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="skeleton-shimmer h-14 w-full rounded-lg" />
              <div className="skeleton-shimmer h-14 w-full rounded-lg" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="skeleton-shimmer h-14 w-full rounded-lg" />
              <div className="skeleton-shimmer h-14 w-full rounded-lg" />
              <div className="skeleton-shimmer h-14 w-full rounded-lg" />
            </div>
            <div className="flex items-center gap-2 border-t border-[#E4E4DE] pt-4">
              <div className="skeleton-shimmer h-10 flex-1 rounded-lg" />
              <div className="skeleton-shimmer h-10 w-20 rounded-lg" />
            </div>
          </div>
        </aside>

        <div className="space-y-6">
          <div className="flex items-center justify-between border-b border-[#E4E4DE] pb-4">
            <div className="skeleton-shimmer h-4 w-56 rounded" />
            <div className="skeleton-shimmer h-6 w-24 rounded-md" />
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {Array.from({ length: 6 }).map((_, index) => (
              <EventCardSkeleton key={`discover-card-sk-${index}`} />
            ))}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#E4E4DE] bg-white px-5 py-4">
            <div className="skeleton-shimmer h-4 w-28 rounded" />
            <div className="flex items-center gap-2">
              <div className="skeleton-shimmer h-9 w-24 rounded-lg" />
              <div className="skeleton-shimmer h-9 w-20 rounded-lg" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

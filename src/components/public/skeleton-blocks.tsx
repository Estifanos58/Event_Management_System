export function EventCardSkeleton() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#E4E4DE] bg-white">
      <div className="skeleton-shimmer relative aspect-16/10 w-full">
        <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between">
          <div className="h-3 w-16 rounded bg-white/40" />
          <div className="h-3 w-20 rounded bg-white/40" />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="skeleton-shimmer h-3.5 w-44 rounded" />
          <div className="skeleton-shimmer h-3.5 w-10 rounded" />
        </div>

        <div className="mt-3 space-y-2">
          <div className="skeleton-shimmer h-5 w-11/12 rounded" />
          <div className="skeleton-shimmer h-5 w-2/3 rounded" />
        </div>

        <div className="mt-3 space-y-1.5">
          <div className="skeleton-shimmer h-3.5 w-full rounded" />
          <div className="skeleton-shimmer h-3.5 w-4/5 rounded" />
        </div>

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between gap-3 border-t border-[#E4E4DE] pt-3.5">
            <div className="space-y-1.5">
              <div className="skeleton-shimmer h-3 w-32 rounded" />
              <div className="skeleton-shimmer h-4 w-20 rounded" />
            </div>
            <div className="skeleton-shimmer h-9 w-9 shrink-0 rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}

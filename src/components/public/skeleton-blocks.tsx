export function EventCardSkeleton() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#DFDFD8] bg-white">
      <div className="skeleton-shimmer relative aspect-16/10 w-full">
        <div className="absolute bottom-3.5 left-5 right-5 flex items-center justify-between">
          <div className="h-3 w-16 rounded bg-white/40" />
          <div className="h-3 w-20 rounded bg-white/40" />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="skeleton-shimmer h-3.5 w-44 rounded" />
          <div className="skeleton-shimmer h-3.5 w-10 rounded" />
        </div>

        <div className="mt-3 space-y-2">
          <div className="skeleton-shimmer h-6 w-11/12 rounded" />
          <div className="skeleton-shimmer h-6 w-2/3 rounded" />
        </div>

        <div className="mt-3 space-y-2">
          <div className="skeleton-shimmer h-4 w-full rounded" />
          <div className="skeleton-shimmer h-4 w-4/5 rounded" />
        </div>

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between gap-3 border-t border-[#E4E4DE] pt-4">
            <div className="space-y-2">
              <div className="skeleton-shimmer h-3.5 w-36 rounded" />
              <div className="skeleton-shimmer h-5 w-24 rounded" />
            </div>
            <div className="skeleton-shimmer h-11 w-11 shrink-0 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

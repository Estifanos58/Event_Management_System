import { EventCardSkeleton } from "@/components/public/skeleton-blocks";

export default function PublicLoading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading public page">
      <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8 space-y-3">
        <div className="skeleton-shimmer h-3.5 w-28 rounded" />
        <div className="skeleton-shimmer h-9 w-72 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-full max-w-xl rounded" />
      </section>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <EventCardSkeleton key={`public-sk-${idx}`} />
        ))}
      </div>
    </div>
  );
}

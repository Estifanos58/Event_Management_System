export default function AuthLoading() {
  return (
    <section aria-busy="true" aria-live="polite" aria-label="Loading form">
      <div className="space-y-2.5">
        <div className="skeleton-shimmer h-3 w-24 rounded" />
        <div className="skeleton-shimmer h-8 w-40 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-full rounded" />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 border-b border-[#E4E4DE] pb-2.5">
        <div className="skeleton-shimmer mx-auto h-4 w-16 rounded" />
        <div className="skeleton-shimmer mx-auto h-4 w-24 rounded" />
      </div>

      <div className="mt-6 space-y-4">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-3 w-24 rounded" />
          <div className="skeleton-shimmer h-11 w-full rounded-xl" />
        </div>
        <div className="space-y-2">
          <div className="skeleton-shimmer h-3 w-20 rounded" />
          <div className="skeleton-shimmer h-11 w-full rounded-xl" />
        </div>
        <div className="skeleton-shimmer mt-2 h-11 w-full rounded-xl" />
      </div>

      <div className="skeleton-shimmer mx-auto mt-6 h-3.5 w-44 rounded" />
    </section>
  );
}

export default function AboutLoading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading about page">
      <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-10">
        <div className="skeleton-shimmer h-3.5 w-36 rounded" />
        <div className="mt-3 space-y-2">
          <div className="skeleton-shimmer h-9 w-full max-w-2xl rounded-lg" />
          <div className="skeleton-shimmer h-9 w-4/5 max-w-xl rounded-lg" />
        </div>
        <div className="mt-4 space-y-2">
          <div className="skeleton-shimmer h-4 w-full max-w-xl rounded" />
          <div className="skeleton-shimmer h-4 w-2/3 max-w-md rounded" />
        </div>
        <div className="skeleton-shimmer mt-6 h-10 w-64 rounded-xl" />
      </section>

      <div className="grid gap-5 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={`about-card-sk-${idx}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-4"
          >
            <div className="skeleton-shimmer h-10 w-10 rounded-xl" />
            <div className="skeleton-shimmer h-5 w-40 rounded" />
            <div className="space-y-2">
              <div className="skeleton-shimmer h-3.5 w-full rounded" />
              <div className="skeleton-shimmer h-3.5 w-5/6 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

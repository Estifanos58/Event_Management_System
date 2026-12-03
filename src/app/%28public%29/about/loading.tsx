export default function AboutLoading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading about page">
      <header className="space-y-2.5">
        <div className="skeleton-shimmer h-9 w-64 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-full max-w-lg rounded" />
      </header>

      <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-4">
        <div className="skeleton-shimmer h-6 w-40 rounded" />
        <div className="skeleton-shimmer h-4 w-72 rounded" />
        <div className="space-y-2 pt-2">
          <div className="skeleton-shimmer h-4 w-full rounded" />
          <div className="skeleton-shimmer h-4 w-4/5 rounded" />
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={`about-card-sk-${idx}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-3"
          >
            <div className="skeleton-shimmer h-5 w-40 rounded" />
            <div className="skeleton-shimmer h-3.5 w-full rounded" />
            <div className="skeleton-shimmer h-3.5 w-5/6 rounded" />
          </div>
        ))}
      </section>
    </div>
  );
}

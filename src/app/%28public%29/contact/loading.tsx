export default function ContactLoading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading contact page">
      <header className="space-y-2.5">
        <div className="skeleton-shimmer h-9 w-64 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-full max-w-md rounded" />
      </header>

      <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-5">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-6 w-44 rounded" />
          <div className="skeleton-shimmer h-4 w-72 rounded" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={`contact-channel-sk-${idx}`}
              className="rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-4 space-y-2.5"
            >
              <div className="skeleton-shimmer h-3 w-28 rounded" />
              <div className="skeleton-shimmer h-4 w-40 rounded" />
              <div className="skeleton-shimmer h-3.5 w-full rounded" />
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-3">
        <div className="skeleton-shimmer h-5 w-48 rounded" />
        <div className="skeleton-shimmer h-3.5 w-full rounded" />
        <div className="skeleton-shimmer h-3.5 w-11/12 rounded" />
        <div className="skeleton-shimmer h-3.5 w-4/5 rounded" />
      </section>
    </div>
  );
}

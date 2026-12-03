export default function ContactLoading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading contact page">
      <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-10">
        <div className="skeleton-shimmer h-3.5 w-36 rounded" />
        <div className="mt-3 skeleton-shimmer h-9 w-80 rounded-lg" />
        <div className="mt-3 space-y-2">
          <div className="skeleton-shimmer h-4 w-full max-w-xl rounded" />
          <div className="skeleton-shimmer h-4 w-2/3 max-w-md rounded" />
        </div>
      </section>

      <div className="grid gap-5 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={`contact-card-sk-${idx}`}
            className="rounded-2xl border border-[#E4E4DE] bg-white p-6 space-y-3"
          >
            <div className="skeleton-shimmer h-10 w-10 rounded-xl" />
            <div className="skeleton-shimmer h-3 w-24 rounded" />
            <div className="skeleton-shimmer h-5 w-44 rounded" />
            <div className="skeleton-shimmer h-3.5 w-full rounded" />
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8 space-y-3">
        <div className="skeleton-shimmer h-6 w-48 rounded" />
        <div className="skeleton-shimmer h-10 w-full rounded" />
        <div className="skeleton-shimmer h-10 w-full rounded" />
        <div className="skeleton-shimmer h-10 w-full rounded" />
      </section>
    </div>
  );
}

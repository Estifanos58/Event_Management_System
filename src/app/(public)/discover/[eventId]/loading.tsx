export default function DiscoverEventDetailLoading() {
  return (
    <div
      className="space-y-8"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading event details"
    >
      <section className="relative flex min-h-[400px] flex-col justify-between overflow-hidden rounded-2xl border border-[#0B0D11]/12 bg-[#0B0D11] p-6 sm:min-h-[460px] sm:p-8 lg:p-10">
        <div className="flex items-center justify-between gap-4">
          <div className="skeleton-shimmer-dark h-9 w-36 rounded-lg" />
          <div className="flex items-center gap-3">
            <div className="skeleton-shimmer-dark h-4 w-24 rounded" />
            <div className="skeleton-shimmer-dark h-9 w-20 rounded-lg" />
          </div>
        </div>

        <div className="space-y-3">
          <div className="skeleton-shimmer-dark h-3.5 w-48 rounded" />
          <div className="skeleton-shimmer-dark h-10 w-full max-w-2xl rounded-lg sm:h-12" />
          <div className="skeleton-shimmer-dark h-4 w-72 rounded" />
        </div>
      </section>

      <section className="grid divide-y divide-[#E4E4DE] rounded-2xl border border-[#E4E4DE] bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={`fact-sk-${idx}`} className="space-y-2.5 p-5 sm:p-6">
            <div className="skeleton-shimmer h-3 w-20 rounded" />
            <div className="skeleton-shimmer h-4 w-44 rounded" />
          </div>
        ))}
      </section>

      <div className="grid gap-8 lg:grid-cols-[1.55fr_1fr] lg:items-start">
        <div className="space-y-8">
          <article className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8">
            <div className="flex items-center justify-between border-b border-[#E4E4DE] pb-4">
              <div className="space-y-2">
                <div className="skeleton-shimmer h-3 w-20 rounded" />
                <div className="skeleton-shimmer h-7 w-48 rounded-lg" />
              </div>
              <div className="skeleton-shimmer h-4 w-28 rounded" />
            </div>

            <div className="mt-5 space-y-2.5">
              <div className="skeleton-shimmer h-4 w-full rounded" />
              <div className="skeleton-shimmer h-4 w-11/12 rounded" />
              <div className="skeleton-shimmer h-4 w-3/4 rounded" />
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-[#E4E4DE] pt-5">
              <div className="skeleton-shimmer h-4 w-40 rounded" />
              <div className="flex gap-2">
                <div className="skeleton-shimmer h-8 w-24 rounded-lg" />
                <div className="skeleton-shimmer h-8 w-28 rounded-lg" />
              </div>
            </div>
          </article>

          <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8">
            <div className="flex items-end justify-between border-b border-[#E4E4DE] pb-4">
              <div className="space-y-2">
                <div className="skeleton-shimmer h-3 w-16 rounded" />
                <div className="skeleton-shimmer h-7 w-40 rounded-lg" />
              </div>
              <div className="skeleton-shimmer h-4 w-20 rounded" />
            </div>
            <div className="mt-2 divide-y divide-[#E4E4DE]">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={`session-sk-${idx}`}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-2">
                    <div className="skeleton-shimmer h-4 w-56 rounded" />
                    <div className="skeleton-shimmer h-3 w-32 rounded" />
                  </div>
                  <div className="skeleton-shimmer h-4 w-36 rounded" />
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8">
            <div className="mb-5 flex items-end justify-between border-b border-[#E4E4DE] pb-4">
              <div className="space-y-2">
                <div className="skeleton-shimmer h-3 w-16 rounded" />
                <div className="skeleton-shimmer h-7 w-56 rounded-lg" />
              </div>
              <div className="skeleton-shimmer h-4 w-16 rounded" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="skeleton-shimmer aspect-21/10 rounded-xl sm:col-span-2" />
              <div className="skeleton-shimmer aspect-16/10 rounded-xl" />
              <div className="skeleton-shimmer aspect-16/10 rounded-xl" />
            </div>
          </section>
        </div>

        <aside className="rounded-2xl border border-[#E4E4DE] bg-white p-6">
          <div className="flex items-baseline justify-between gap-3">
            <div className="space-y-2">
              <div className="skeleton-shimmer h-3 w-20 rounded" />
              <div className="skeleton-shimmer h-6 w-32 rounded" />
            </div>
            <div className="space-y-2 text-right">
              <div className="skeleton-shimmer ml-auto h-3 w-16 rounded" />
              <div className="skeleton-shimmer h-6 w-20 rounded" />
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            <div className="skeleton-shimmer h-1.5 w-full rounded-full" />
            <div className="flex justify-between">
              <div className="skeleton-shimmer h-3 w-24 rounded" />
              <div className="skeleton-shimmer h-3 w-20 rounded" />
            </div>
          </div>

          <div className="mt-6 space-y-3 border-t border-[#E4E4DE] pt-5">
            <div className="flex justify-between">
              <div className="skeleton-shimmer h-4 w-24 rounded" />
              <div className="skeleton-shimmer h-4 w-16 rounded" />
            </div>
            <div className="divide-y divide-[#E4E4DE] rounded-xl border border-[#E4E4DE]">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={`tier-sk-${idx}`} className="space-y-2 p-3.5">
                  <div className="flex justify-between">
                    <div className="skeleton-shimmer h-4 w-32 rounded" />
                    <div className="skeleton-shimmer h-4 w-16 rounded" />
                  </div>
                  <div className="skeleton-shimmer h-3 w-28 rounded" />
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 space-y-2.5">
            <div className="skeleton-shimmer h-11 w-full rounded-xl" />
            <div className="skeleton-shimmer mx-auto h-3 w-44 rounded" />
          </div>
        </aside>
      </div>
    </div>
  );
}

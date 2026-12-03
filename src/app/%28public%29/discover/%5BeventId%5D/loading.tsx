export default function DiscoverEventDetailLoading() {
  return (
    <div className="space-y-10" aria-busy="true" aria-label="Loading event details">
      <section className="flex min-h-[360px] flex-col justify-between overflow-hidden rounded-2xl border border-[#0B0D11]/12 bg-[#0B0D11] sm:min-h-[430px]">
        <div className="flex items-center justify-between p-6 sm:p-8">
          <div className="skeleton-shimmer-dark h-9 w-36 rounded-lg" />
          <div className="skeleton-shimmer-dark h-4 w-28 rounded" />
        </div>

        <div className="space-y-3 p-6 sm:p-8 lg:p-10">
          <div className="skeleton-shimmer-dark h-3.5 w-48 rounded" />
          <div className="skeleton-shimmer-dark h-10 w-full max-w-2xl rounded-lg sm:h-12" />
          <div className="skeleton-shimmer-dark h-4 w-72 rounded" />
        </div>
      </section>

      <div className="grid gap-10 lg:grid-cols-[1fr_376px] lg:items-start">
        <div className="space-y-12">
          <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6 sm:p-8">
            <div className="grid gap-6 border-b border-[#E4E4DE] pb-6 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={`detail-meta-${idx}`} className="flex items-start gap-3">
                  <div className="skeleton-shimmer mt-0.5 h-4 w-4 shrink-0 rounded" />
                  <div className="flex-1 space-y-2">
                    <div className="skeleton-shimmer h-3 w-16 rounded" />
                    <div className="skeleton-shimmer h-4 w-44 rounded" />
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-3 pt-6">
              <div className="skeleton-shimmer h-6 w-44 rounded" />
              <div className="skeleton-shimmer h-4 w-full rounded" />
              <div className="skeleton-shimmer h-4 w-11/12 rounded" />
              <div className="skeleton-shimmer h-4 w-3/4 rounded" />
            </div>
          </section>

          <section className="space-y-5">
            <div className="flex items-baseline justify-between border-b border-[#E4E4DE] pb-3.5">
              <div className="space-y-2">
                <div className="skeleton-shimmer h-3 w-20 rounded" />
                <div className="skeleton-shimmer h-7 w-44 rounded" />
              </div>
              <div className="skeleton-shimmer h-3.5 w-20 rounded" />
            </div>

            <div className="divide-y divide-[#E4E4DE] rounded-2xl border border-[#E4E4DE] bg-white">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={`session-sk-${idx}`}
                  className="grid gap-3 p-5 sm:grid-cols-[180px_1fr] sm:gap-6"
                >
                  <div className="space-y-1.5">
                    <div className="skeleton-shimmer h-3 w-8 rounded" />
                    <div className="skeleton-shimmer h-3.5 w-32 rounded" />
                    <div className="skeleton-shimmer h-3 w-28 rounded" />
                  </div>
                  <div className="space-y-2">
                    <div className="skeleton-shimmer h-5 w-64 rounded" />
                    <div className="skeleton-shimmer h-3.5 w-36 rounded" />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-5">
            <div className="flex items-baseline justify-between border-b border-[#E4E4DE] pb-3.5">
              <div className="space-y-2">
                <div className="skeleton-shimmer h-3 w-16 rounded" />
                <div className="skeleton-shimmer h-7 w-40 rounded" />
              </div>
              <div className="skeleton-shimmer h-3.5 w-32 rounded" />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="skeleton-shimmer aspect-21/10 rounded-xl sm:col-span-2" />
              <div className="skeleton-shimmer aspect-16/10 rounded-xl" />
              <div className="skeleton-shimmer aspect-16/10 rounded-xl" />
            </div>
          </section>
        </div>

        <aside className="space-y-5">
          <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6">
            <div className="flex items-baseline justify-between">
              <div className="space-y-2">
                <div className="skeleton-shimmer h-3 w-20 rounded" />
                <div className="skeleton-shimmer h-6 w-32 rounded" />
              </div>
              <div className="space-y-1.5 text-right">
                <div className="skeleton-shimmer ml-auto h-3 w-16 rounded" />
                <div className="skeleton-shimmer h-6 w-20 rounded" />
              </div>
            </div>

            <div className="skeleton-shimmer mt-4 h-1.5 w-full rounded-full" />
            <div className="mt-2.5 flex justify-between">
              <div className="skeleton-shimmer h-3 w-28 rounded" />
              <div className="skeleton-shimmer h-3 w-20 rounded" />
            </div>

            <div className="mt-6 space-y-3 border-t border-[#E4E4DE] pt-5">
              <div className="flex justify-between">
                <div className="skeleton-shimmer h-4 w-24 rounded" />
                <div className="skeleton-shimmer h-3.5 w-16 rounded" />
              </div>
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={`tier-sk-${idx}`}
                  className="rounded-xl border border-[#E4E4DE] p-3.5"
                >
                  <div className="flex items-start justify-between">
                    <div className="space-y-1.5">
                      <div className="skeleton-shimmer h-4 w-36 rounded" />
                      <div className="skeleton-shimmer h-3 w-28 rounded" />
                    </div>
                    <div className="skeleton-shimmer h-4 w-16 rounded" />
                  </div>
                </div>
              ))}
            </div>

            <div className="skeleton-shimmer mt-6 h-11 w-full rounded-xl" />
          </div>

          <div className="rounded-2xl border border-[#E4E4DE] bg-white p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <div className="skeleton-shimmer h-3 w-28 rounded" />
                <div className="skeleton-shimmer h-5 w-40 rounded" />
              </div>
              <div className="skeleton-shimmer h-5 w-12 rounded" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-[#E4E4DE] pt-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={`trust-sk-${idx}`} className="space-y-1.5">
                  <div className="skeleton-shimmer h-3 w-20 rounded" />
                  <div className="skeleton-shimmer h-4 w-12 rounded" />
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

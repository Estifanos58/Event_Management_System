import { EventCardSkeleton } from "@/components/public/skeleton-blocks";

export default function RootLoading() {
  return (
    <div
      className="min-h-screen bg-[#F8F8F6] text-[#0B0D11]"
      aria-busy="true"
      aria-label="Loading Event Empire home page"
    >
      <header className="sticky top-0 z-40 border-b border-[#E4E4DE]/90 bg-[#F8F8F6]/90">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-8 px-6">
          <div className="skeleton-shimmer h-5 w-32 rounded" />
          <div className="hidden items-center gap-7 md:flex">
            <div className="skeleton-shimmer h-4 w-16 rounded" />
            <div className="skeleton-shimmer h-4 w-20 rounded" />
            <div className="skeleton-shimmer h-4 w-12 rounded" />
            <div className="skeleton-shimmer h-4 w-16 rounded" />
          </div>
          <div className="skeleton-shimmer h-9 w-24 rounded-lg" />
        </div>
      </header>

      <main id="main-content">
        <section className="mx-auto w-full max-w-7xl px-6 pb-16 pt-10 lg:pb-24 lg:pt-16">
          <div className="grid gap-10 lg:grid-cols-[1.06fr_0.94fr] lg:items-stretch">
            <div className="flex flex-col justify-center py-2">
              <div className="skeleton-shimmer h-3.5 w-40 rounded" />

              <div className="mt-5 space-y-3">
                <div className="skeleton-shimmer h-10 w-full rounded-lg sm:h-12" />
                <div className="skeleton-shimmer h-10 w-4/5 rounded-lg sm:h-12" />
              </div>

              <div className="mt-5 space-y-2.5">
                <div className="skeleton-shimmer h-4 w-full max-w-xl rounded" />
                <div className="skeleton-shimmer h-4 w-5/6 max-w-lg rounded" />
              </div>

              <div className="mt-8 rounded-2xl border border-[#E4E4DE] bg-white p-2 shadow-sm">
                <div className="grid gap-2 sm:grid-cols-[1.2fr_0.9fr_auto]">
                  <div className="skeleton-shimmer h-11 rounded-lg" />
                  <div className="skeleton-shimmer h-11 rounded-lg" />
                  <div className="skeleton-shimmer h-11 w-full rounded-xl sm:w-28" />
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="skeleton-shimmer h-3.5 w-14 rounded" />
                  <div className="skeleton-shimmer h-3.5 w-10 rounded" />
                  <div className="skeleton-shimmer h-3.5 w-12 rounded" />
                  <div className="skeleton-shimmer h-3.5 w-14 rounded" />
                </div>
                <div className="skeleton-shimmer h-4 w-28 rounded" />
              </div>

              <div className="mt-6 border-t border-[#E4E4DE] pt-4">
                <div className="skeleton-shimmer h-3.5 w-80 max-w-full rounded" />
              </div>
            </div>

            <div className="flex min-h-[430px] flex-col justify-between overflow-hidden rounded-2xl border border-[#0B0D11]/14 bg-[#0B0D11] lg:min-h-[480px]">
              <div className="flex items-center justify-between p-6">
                <div className="skeleton-shimmer-dark h-3.5 w-40 rounded" />
                <div className="skeleton-shimmer-dark h-8 w-24 rounded-lg" />
              </div>
              <div className="border-t border-white/15 bg-[#0B0D11]/82 p-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="skeleton-shimmer-dark h-3 w-32 rounded" />
                  <div className="skeleton-shimmer-dark h-3 w-20 rounded" />
                </div>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div className="space-y-2">
                    <div className="skeleton-shimmer-dark h-6 w-64 rounded" />
                    <div className="skeleton-shimmer-dark h-3.5 w-48 rounded" />
                  </div>
                  <div className="skeleton-shimmer-dark h-9 w-28 rounded-lg" />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-[#E4E4DE] bg-white">
          <div className="mx-auto grid w-full max-w-7xl divide-y divide-[#E4E4DE] px-6 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={`metric-sk-${idx}`} className="py-7 sm:px-6 first:sm:pl-0 last:sm:pr-0">
                <div className="skeleton-shimmer h-3.5 w-32 rounded" />
                <div className="skeleton-shimmer mt-2.5 h-8 w-20 rounded" />
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto w-full max-w-7xl px-6 pb-8 pt-16 lg:pt-22">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4DE] pb-5 lg:flex-row lg:items-end">
            <div className="space-y-2.5">
              <div className="skeleton-shimmer h-3.5 w-32 rounded" />
              <div className="skeleton-shimmer h-9 w-72 rounded-lg" />
              <div className="skeleton-shimmer h-4 w-96 max-w-full rounded" />
            </div>
            <div className="flex items-center gap-3">
              <div className="skeleton-shimmer h-10 w-48 rounded-xl" />
              <div className="skeleton-shimmer h-9 w-9 rounded-xl" />
              <div className="skeleton-shimmer h-9 w-9 rounded-xl" />
            </div>
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <EventCardSkeleton key={`carousel-sk-${idx}`} />
            ))}
          </div>
        </section>

        <section className="mx-auto w-full max-w-7xl px-6 py-16 lg:py-22">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-2.5">
              <div className="skeleton-shimmer h-3.5 w-24 rounded" />
              <div className="skeleton-shimmer h-9 w-64 rounded-lg" />
            </div>
            <div className="skeleton-shimmer h-4 w-72 rounded" />
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-12">
            <div className="skeleton-shimmer h-80 rounded-2xl lg:col-span-7 sm:h-[340px]" />
            <div className="skeleton-shimmer h-80 rounded-2xl lg:col-span-5 sm:h-[340px]" />
            <div className="skeleton-shimmer h-72 rounded-2xl lg:col-span-5 sm:h-[310px]" />
            <div className="skeleton-shimmer h-72 rounded-2xl lg:col-span-7 sm:h-[310px]" />
          </div>
        </section>

        <section className="bg-[#0B0D11] py-20 lg:py-28">
          <div className="mx-auto w-full max-w-7xl px-6">
            <div className="grid gap-8 border-b border-white/10 pb-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
              <div className="space-y-3">
                <div className="skeleton-shimmer-dark h-3.5 w-36 rounded" />
                <div className="skeleton-shimmer-dark h-10 w-96 max-w-full rounded-lg" />
              </div>
              <div className="flex flex-col gap-4 lg:items-end">
                <div className="skeleton-shimmer-dark h-4 w-80 max-w-full rounded" />
                <div className="flex gap-3">
                  <div className="skeleton-shimmer-dark h-11 w-36 rounded-lg" />
                  <div className="skeleton-shimmer-dark h-11 w-40 rounded-lg" />
                </div>
              </div>
            </div>

            <div className="mt-10 grid gap-8 lg:grid-cols-[0.86fr_1.14fr]">
              <div className="divide-y divide-white/10 border-y border-white/10">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={`ops-sk-${idx}`} className="space-y-2 px-5 py-5">
                    <div className="skeleton-shimmer-dark h-4 w-48 rounded" />
                    <div className="skeleton-shimmer-dark h-3.5 w-full rounded" />
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-white/12 bg-[#12151D] p-6 sm:p-8">
                <div className="skeleton-shimmer-dark h-5 w-44 rounded" />
                <div className="skeleton-shimmer-dark mt-6 h-44 w-full rounded-xl" />
                <div className="mt-6 grid grid-cols-3 gap-4 border-t border-white/10 pt-5">
                  <div className="skeleton-shimmer-dark h-10 rounded" />
                  <div className="skeleton-shimmer-dark h-10 rounded" />
                  <div className="skeleton-shimmer-dark h-10 rounded" />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
